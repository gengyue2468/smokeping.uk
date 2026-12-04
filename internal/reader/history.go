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
	step := e.manifest.Step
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
		if a.CF == cf && a.Resolution > 0 && a.Rows >= ((now-start+a.Resolution-1)/a.Resolution) {
			candidates = append(candidates, a.Resolution)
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
	if (end-start+res-1)/res+2 > maxFetchRows {
		return nil, requestError{400, "resource_limit"}
	}
	series := []M{}
	var node *Node
	for _, source := range selected {
		var file string
		node, file, err = e.path(target, source)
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
		index := map[string]int{}
		for i, name := range names {
			index[name] = i
		}
		rows := [][]any{}
		timestamps := []int64{}
		for i, raw := range values {
			stamp := first + int64(i+1)*actual
			if stamp <= start || stamp > end {
				continue
			}
			row := make([]any, 3+node.Pings)
			for col := range row {
				name := ""
				scale := 1.0
				switch col {
				case 0:
					name = "median"
					scale = 1000
				case 1:
					name = "loss"
					scale = 100 / float64(node.Pings)
				case 2:
					name = "uptime"
				default:
					name = fmt.Sprintf("ping%d", col-2)
					scale = 1000
				}
				if idx, ok := index[name]; ok && idx < len(raw) && valid(raw[idx]) {
					row[col] = math.RoundToEven(raw[idx]*scale*1e6) / 1e6
				}
			}
			rows = append(rows, row)
			timestamps = append(timestamps, stamp)
		}
		factor := max(int64(1), (int64(len(rows))+points-1)/points)
		native := actual
		if factor > 1 {
			output := actual * factor
			alignedStart := (start + output - 1) / output * output
			alignedEnd := end / output * output
			buckets := map[int64][][]any{}
			for i, stamp := range timestamps {
				bucket := (stamp + output - 1) / output * output
				if alignedStart < bucket && bucket <= alignedEnd {
					buckets[bucket] = append(buckets[bucket], rows[i])
				}
			}
			rows = [][]any{}
			timestamps = []int64{}
			for stamp := alignedStart + output; stamp <= alignedEnd; stamp += output {
				row := make([]any, 3+node.Pings)
				for col := range row {
					n := 0
					sum := 0.0
					extreme := 0.0
					for _, r := range buckets[stamp] {
						if r[col] != nil {
							v := r[col].(float64)
							if n == 0 {
								extreme = v
							}
							if cf == "MIN" {
								extreme = math.Min(extreme, v)
							} else if cf == "MAX" {
								extreme = math.Max(extreme, v)
							}
							sum += v
							n++
						}
					}
					if n > 0 {
						if cf == "AVERAGE" {
							row[col] = sum / float64(n)
						} else {
							row[col] = extreme
						}
					}
				}
				rows = append(rows, row)
				timestamps = append(timestamps, stamp)
			}
			actual = output
		}
		stats := M{}
		for col, name := range []string{"medianMs", "lossPercent"} {
			nums := []float64{}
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
		if len(timestamps) > 0 {
			seriesStart = timestamps[0] - actual
		}
		series = append(series, M{"source": source, "available": true, "start": seriesStart, "step": actual, "nativeStep": native, "rows": rows, "statistics": stats})
	}
	columns := []string{"medianMs", "lossPercent", "uptimeSeconds"}
	for i := 1; i <= node.Pings; i++ {
		columns = append(columns, fmt.Sprintf("ping%dMs", i))
	}
	return M{"version": 1, "target": target, "start": start, "end": end, "cf": cf, "pings": node.Pings, "columns": columns, "series": series}, nil
}
