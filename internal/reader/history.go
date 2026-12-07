package reader

import (
	"fmt"
	"math"
	"net/url"
	"os"
	"sort"
	"strconv"
	"strings"
)

const (
	// maxHistoryCells bounds total rows*columns fetched across all series.
	maxHistoryCells = 8 << 20
	// maxHistoryOutputCells bounds the JSON cells actually returned. The reader
	// rejects bodies over 4 MiB, so reject large requests up front instead of
	// allocating the full result and failing afterwards.
	maxHistoryOutputCells = 400000
)

func (e *reader) history(q url.Values) (any, error) {
	target := q.Get("target")
	selected := strings.Split(q.Get("sources"), ",")
	if len(selected) < 1 || len(selected) > 32 {
		return nil, requestError{400, "invalid_sources"}
	}
	seen := map[string]bool{}
	for _, s := range selected {
		if seen[s] {
			return nil, requestError{400, "invalid_sources"}
		}
		seen[s] = true
	}
	node, _, err := e.path(target, selected[0])
	if err != nil {
		return nil, err
	}
	step := node.Step
	if step <= 0 {
		step = e.manifest.Step
	}
	now := e.now().Unix() / step * step
	end, err := integer(param(q, "end", strconv.FormatInt(now, 10)), 1, now)
	if err != nil {
		return nil, err
	}
	end = end / step * step
	var start int64
	if q.Has("start") {
		if q.Has("range") {
			return nil, requestError{400, "invalid_range"}
		}
		start, err = integer(q.Get("start"), max(int64(1), end-ranges["360d"]), end-step)
		if err != nil {
			return nil, err
		}
		start = start / step * step
	} else {
		duration, ok := ranges[param(q, "range", "30h")]
		if !ok {
			return nil, requestError{400, "invalid_range"}
		}
		start = end - duration
	}
	if start < now-ranges["360d"]-step || end <= start {
		return nil, requestError{400, "invalid_range"}
	}
	points, err := integer(param(q, "points", "600"), 100, 1200)
	if err != nil {
		return nil, err
	}
	cf := param(q, "cf", "AVERAGE")
	if cf != "AVERAGE" && cf != "MIN" && cf != "MAX" {
		return nil, requestError{400, "invalid_cf"}
	}
	candidates := []int64{}
	for _, a := range e.manifest.Archives {
		res := a.Steps * step
		if res <= 0 || a.CF != cf {
			continue
		}
		if a.Rows >= ((now - start + res - 1) / res) {
			candidates = append(candidates, res)
		}
	}
	if len(candidates) == 0 {
		return nil, requestError{400, "resolution_unavailable"}
	}
	sort.Slice(candidates, func(i, j int) bool { return candidates[i] < candidates[j] })
	res := candidates[len(candidates)-1]
	for _, r := range candidates {
		if (end-start+r-1)/r <= points {
			res = r
			break
		}
	}
	// librrd allocates its result before returning; cap the worst-case native
	// allocation before calling it, including boundary rows.
	rows := (end-start+res-1)/res + 2
	cols := int64(3 + node.Pings)
	if rows > maxFetchRows {
		return nil, requestError{400, "resource_limit"}
	}
	if rows*cols > maxFetchCells {
		return nil, requestError{400, "resource_limit"}
	}
	// A series is downsampled to at most points+2 rows, so this upper bound
	// predicts the final JSON size before any librrd fetch happens.
	outRows := rows
	if outRows > points+2 {
		outRows = points + 2
	}
	if int64(len(selected))*outRows*cols > maxHistoryOutputCells {
		return nil, requestError{400, "resource_limit"}
	}
	series := []M{}
	cells := 0
	for _, source := range selected {
		if e.ctx != nil {
			if err := e.ctx.Err(); err != nil {
				return nil, err
			}
		}
		var file string
		_, file, err = e.path(target, source)
		if err != nil {
			return nil, err
		}
		if st, er := os.Stat(file); er != nil || !st.Mode().IsRegular() {
			series = append(series, M{"source": source, "available": false, "start": start, "step": res, "rows": [][]any{}, "statistics": M{}})
			continue
		}
		first, actual, names, values, er := e.rrd.Fetch(file, cf, start, end, res)
		if er != nil {
			return nil, er
		}
		if actual < res || len(values) > maxFetchRows {
			return nil, fmt.Errorf("invalid RRD resolution")
		}
		cells += (len(values) + 2) * (3 + node.Pings)
		if cells > maxHistoryCells {
			return nil, requestError{400, "resource_limit"}
		}
		index := map[string]int{}
		for i, name := range names {
			index[name] = i
		}
		columnIndex := make([]int, 3+node.Pings)
		columnScale := make([]float64, len(columnIndex))
		for col := range columnIndex {
			name, scale := "", 1.0
			switch col {
			case 0:
				name, scale = "median", 1000
			case 1:
				name, scale = "loss", 100/float64(node.Pings)
			case 2:
				name = "uptime"
			default:
				name, scale = fmt.Sprintf("ping%d", col-2), 1000
			}
			columnIndex[col] = -1
			if idx, ok := index[name]; ok {
				columnIndex[col] = idx
			}
			columnScale[col] = scale
		}
		numCols := len(columnIndex)
		lo, hi := len(values), 0
		for i := range values {
			stamp := first + int64(i+1)*actual
			if stamp <= start {
				continue
			}
			if stamp > end {
				break
			}
			if lo == len(values) {
				lo = i
			}
			hi = i + 1
		}
		inRange := int64(0)
		if lo < hi {
			inRange = int64(hi - lo)
		}
		factor := max(int64(1), (inRange+points-1)/points)
		native := actual
		var rows [][]any
		firstStamp := int64(0)
		hasFirst := false
		if factor == 1 {
			rows = make([][]any, 0, inRange)
			for i := lo; i < hi; i++ {
				if (i-lo)%256 == 0 && e.ctx != nil {
					if err := e.ctx.Err(); err != nil {
						return nil, err
					}
				}
				raw := values[i]
				stamp := first + int64(i+1)*actual
				row := make([]any, numCols)
				for col, idx := range columnIndex {
					if idx >= 0 && idx < len(raw) && valid(raw[idx]) {
						row[col] = math.RoundToEven(raw[idx]*columnScale[col]*1e6) / 1e6
					}
				}
				if !hasFirst {
					firstStamp = stamp
					hasFirst = true
				}
				rows = append(rows, row)
			}
		} else {
			output := actual * factor
			alignedStart := (start + output - 1) / output * output
			alignedEnd := end / output * output
			capRows := 0
			if alignedStart+output <= alignedEnd {
				capRows = int((alignedEnd - alignedStart) / output)
			}
			rows = make([][]any, 0, capRows)
			counts := make([]int, numCols)
			sums := make([]float64, numCols)
			extremes := make([]float64, numCols)
			vi := lo
			for stamp := alignedStart + output; stamp <= alignedEnd; stamp += output {
				if e.ctx != nil {
					if err := e.ctx.Err(); err != nil {
						return nil, err
					}
				}
				clear(counts)
				clear(sums)
				clear(extremes)
				for vi < hi {
					rawStamp := first + int64(vi+1)*actual
					bucket := (rawStamp + output - 1) / output * output
					if bucket < stamp {
						vi++
						continue
					}
					if bucket > stamp {
						break
					}
					raw := values[vi]
					for col, idx := range columnIndex {
						if idx >= 0 && idx < len(raw) && valid(raw[idx]) {
							v := math.RoundToEven(raw[idx]*columnScale[col]*1e6) / 1e6
							if counts[col] == 0 {
								extremes[col] = v
							} else if cf == "MIN" {
								extremes[col] = math.Min(extremes[col], v)
							} else if cf == "MAX" {
								extremes[col] = math.Max(extremes[col], v)
							}
							sums[col] += v
							counts[col]++
						}
					}
					vi++
				}
				row := make([]any, numCols)
				for col := range row {
					if counts[col] > 0 {
						if cf == "AVERAGE" {
							row[col] = sums[col] / float64(counts[col])
						} else {
							row[col] = extremes[col]
						}
					}
				}
				if !hasFirst {
					firstStamp = stamp
					hasFirst = true
				}
				rows = append(rows, row)
			}
			actual = output
		}
		stats := M{}
		nums := make([]float64, 0, len(rows))
		for col, name := range []string{"medianMs", "lossPercent"} {
			nums = nums[:0]
			for _, r := range rows {
				if r[col] != nil {
					nums = append(nums, r[col].(float64))
				}
			}
			s := M{"min": nil, "max": nil, "average": nil, "last": nil, "stddev": nil, "knownPoints": len(nums)}
			if len(nums) > 0 {
				mn, mx, sum := nums[0], nums[0], 0.0
				for _, v := range nums {
					mn = math.Min(mn, v)
					mx = math.Max(mx, v)
					sum += v
				}
				avg := sum / float64(len(nums))
				variance := 0.0
				for _, v := range nums {
					variance += (v - avg) * (v - avg)
				}
				s["min"] = mn
				s["max"] = mx
				s["average"] = avg
				s["last"] = nums[len(nums)-1]
				s["stddev"] = math.Sqrt(variance / float64(len(nums)))
			}
			stats[name] = s
		}
		seriesStart := start
		if hasFirst {
			seriesStart = firstStamp - actual
		}
		series = append(series, M{"source": source, "available": true, "start": seriesStart, "step": actual, "nativeStep": native, "rows": rows, "statistics": stats})
	}
	columns := []string{"medianMs", "lossPercent", "uptimeSeconds"}
	for i := 1; i <= node.Pings; i++ {
		columns = append(columns, fmt.Sprintf("ping%dMs", i))
	}
	return M{"version": 1, "target": target, "start": start, "end": end, "cf": cf, "pings": node.Pings, "columns": columns, "series": series}, nil
}
