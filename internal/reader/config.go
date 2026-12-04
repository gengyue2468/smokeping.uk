package reader

import (
	"bufio"
	"fmt"
	"os"
	"path/filepath"
	"regexp"
	"strconv"
	"strings"
)

type M = map[string]any

var ranges = map[string]int64{"3h": 10800, "10h": 36000, "30h": 108000, "10d": 864000, "360d": 31104000}
var ident = regexp.MustCompile(`^[A-Za-z0-9_-]+$`)
var targetRE = regexp.MustCompile(`^[A-Za-z0-9_-]+(?:\.[A-Za-z0-9_-]+)*$`)
var sectionRE = regexp.MustCompile(`^(\++)\s*([A-Za-z0-9_-]+)$`)
var archiveRE = regexp.MustCompile(`^(AVERAGE|MIN|MAX)\s+[\d.]+\s+(\d+)\s+(\d+)$`)
var sorterRE = regexp.MustCompile(`^(StdDev|Max|Loss|Median)\(entries=>(\d+)\)$`)
var presetRE = regexp.MustCompile(`^"([^"\n]+)"\s+(\d+[hd])$`)
var colorRE = regexp.MustCompile(`^[a-fA-F0-9]{6}$`)

type Archive struct {
	CF         string `json:"cf"`
	Steps      int64  `json:"steps"`
	Rows       int64  `json:"rows"`
	Resolution int64  `json:"resolution"`
}
type Node struct {
	ID             string   `json:"id"`
	Parent         *string  `json:"parent"`
	Menu           string   `json:"menu"`
	Title          string   `json:"title"`
	Remark         *string  `json:"remark,omitempty"`
	Host           *string  `json:"host,omitempty"`
	Lookup         *string  `json:"lookup,omitempty"`
	Authoritative  *string  `json:"authoritative,omitempty"`
	RequireNoerror *string  `json:"require_noerror,omitempty"`
	Probe          *string  `json:"probe"`
	Step           int64    `json:"step"`
	Pings          int      `json:"pings"`
	Sources        []string `json:"sources"`
}
type Source struct {
	ID    string  `json:"id"`
	Name  string  `json:"name"`
	Color *string `json:"color"`
}
type Chart struct {
	ID     string  `json:"id"`
	Menu   *string `json:"menu,omitempty"`
	Title  *string `json:"title,omitempty"`
	Format *string `json:"format,omitempty"`
	Metric string  `json:"metric"`
	Unit   string  `json:"unit"`
	Limit  int     `json:"limit"`
}
type Presentation struct {
	Overview int64   `json:"overviewSeconds"`
	Detail   []M     `json:"detailRanges"`
	Charts   []Chart `json:"charts"`
}
type Manifest struct {
	Version      int              `json:"version"`
	Step         int64            `json:"step"`
	Pings        int              `json:"pings"`
	Sources      []Source         `json:"sources"`
	Targets      []Node           `json:"targets"`
	Presentation Presentation     `json:"presentation"`
	Ranges       map[string]int64 `json:"ranges"`
	Archives     []Archive        `json:"archives"`
	ChartLimits  map[string]int   `json:"chartLimits"`
}

func strptr(s string) *string { return &s }
func properties(dir, name string, skip bool) ([]string, error) {
	f, e := os.Open(filepath.Join(dir, name))
	if e != nil {
		return nil, e
	}
	defer f.Close()
	var out []string
	sc := bufio.NewScanner(f)
	sc.Buffer(make([]byte, 4096), 1024*1024)
	for sc.Scan() {
		s := strings.TrimSpace(sc.Text())
		if s == "" || strings.HasPrefix(s, "#") || strings.HasPrefix(s, "***") {
			continue
		}
		if skip && s == "@include /config/pathnames" {
			continue
		}
		if strings.HasPrefix(s, "@") || strings.HasSuffix(s, `\`) {
			return nil, fmt.Errorf("unsupported config expansion")
		}
		out = append(out, s)
	}
	return out, sc.Err()
}
func keyval(s string) (string, string, bool) {
	k, v, ok := strings.Cut(s, "=")
	return strings.TrimSpace(k), strings.TrimSpace(v), ok
}
func parseConfig(dir string) (*Manifest, error) {
	m := &Manifest{Version: 1, Ranges: ranges, Sources: []Source{{ID: "master", Name: "Master"}}, Targets: []Node{{ID: "", Menu: "Top", Title: "SmokePing"}}, Archives: []Archive{}, ChartLimits: map[string]int{}, Presentation: Presentation{Overview: 36000, Detail: []M{}, Charts: []Chart{}}}
	db := map[string]string{}
	lines, e := properties(dir, "Database", false)
	if e != nil {
		return nil, e
	}
	for _, s := range lines {
		if k, v, ok := keyval(s); ok {
			db[k] = v
		} else if a := archiveRE.FindStringSubmatch(s); a != nil {
			st, _ := strconv.ParseInt(a[2], 10, 64)
			rows, _ := strconv.ParseInt(a[3], 10, 64)
			if st <= 0 || rows <= 0 {
				return nil, fmt.Errorf("invalid archive")
			}
			m.Archives = append(m.Archives, Archive{CF: a[1], Steps: st, Rows: rows})
		}
	}
	step, e := strconv.ParseInt(db["step"], 10, 64)
	if e != nil || step < 1 || step > 3600 {
		return nil, fmt.Errorf("invalid step")
	}
	pings, e := strconv.Atoi(db["pings"])
	if e != nil || pings < 1 || pings > 100 || len(m.Archives) == 0 {
		return nil, fmt.Errorf("invalid pings or archives")
	}
	m.Step = step
	m.Pings = pings
	for i := range m.Archives {
		m.Archives[i].Resolution = m.Archives[i].Steps * step
		if m.Archives[i].Resolution <= 0 {
			return nil, fmt.Errorf("invalid resolution")
		}
	}
	lines, e = properties(dir, "General", true)
	if e != nil {
		return nil, e
	}
	for _, s := range lines {
		if strings.HasPrefix(s, "display_name") {
			if _, v, ok := keyval(s); ok {
				m.Sources[0].Name = v
			}
		}
	}
	lines, e = properties(dir, "Slaves", false)
	if e != nil {
		return nil, e
	}
	for _, s := range lines {
		if strings.HasPrefix(s, "+") {
			id := strings.TrimSpace(s[1:])
			if !ident.MatchString(id) {
				return nil, fmt.Errorf("invalid source")
			}
			m.Sources = append(m.Sources, Source{ID: id, Name: id})
		} else if k, v, ok := keyval(s); ok && len(m.Sources) > 1 {
			src := &m.Sources[len(m.Sources)-1]
			if k == "display_name" {
				src.Name = v
			}
			if k == "color" && colorRE.MatchString(v) {
				src.Color = strptr("#" + v)
			}
		}
	}
	lines, e = properties(dir, "Targets", false)
	if e != nil {
		return nil, e
	}
	inherited := []map[string]string{{}}
	stack := []int{}
	cur := 0
	for _, s := range lines {
		if a := sectionRE.FindStringSubmatch(s); a != nil {
			depth := len(a[1])
			if depth > len(stack)+1 {
				return nil, fmt.Errorf("invalid hierarchy")
			}
			stack = stack[:depth-1]
			parent := 0
			if len(stack) > 0 {
				parent = stack[len(stack)-1]
			}
			id := a[2]
			if m.Targets[parent].ID != "" {
				id = m.Targets[parent].ID + "." + id
			}
			pid := m.Targets[parent].ID
			m.Targets = append(m.Targets, Node{ID: id, Parent: &pid, Menu: a[2], Title: a[2]})
			cp := map[string]string{}
			for k, v := range inherited[parent] {
				cp[k] = v
			}
			inherited = append(inherited, cp)
			cur = len(m.Targets) - 1
			stack = append(stack, cur)
		} else if k, v, ok := keyval(s); ok {
			n := &m.Targets[cur]
			switch k {
			case "probe", "slaves", "nomasterpoll", "pings", "step":
				inherited[cur][k] = v
			case "menu":
				n.Menu = v
			case "title":
				n.Title = v
			case "remark":
				n.Remark = strptr(v)
			case "host":
				n.Host = strptr(v)
			case "lookup":
				n.Lookup = strptr(v)
			case "authoritative":
				n.Authoritative = strptr(v)
			case "require_noerror":
				n.RequireNoerror = strptr(v)
			case "multihost":
				return nil, fmt.Errorf("unsupported target expression")
			}
		}
	}
	known := map[string]bool{}
	for _, s := range m.Sources {
		known[s.ID] = true
	}
	for i := range m.Targets {
		n := &m.Targets[i]
		c := inherited[i]
		n.Step = step
		n.Pings = pings
		n.Sources = []string{}
		if v, ok := c["probe"]; ok {
			n.Probe = strptr(v)
		}
		if v, ok := c["step"]; ok {
			n.Step, e = strconv.ParseInt(v, 10, 64)
			if e != nil {
				return nil, e
			}
		}
		if v, ok := c["pings"]; ok {
			n.Pings, e = strconv.Atoi(v)
			if e != nil {
				return nil, e
			}
		}
		if n.Step != step || n.Pings != pings {
			return nil, fmt.Errorf("unsupported sampling override")
		}
		assigned := strings.Fields(c["slaves"])
		for _, s := range assigned {
			if !known[s] || s == "master" {
				return nil, fmt.Errorf("unknown source")
			}
		}
		if n.Host != nil {
			if c["nomasterpoll"] != "yes" {
				n.Sources = append(n.Sources, "master")
			}
			n.Sources = append(n.Sources, assigned...)
		}
	}
	if len(m.Targets) > 512 || len(m.Sources) > 32 {
		return nil, fmt.Errorf("configuration too large")
	}
	lines, e = properties(dir, "Presentation", false)
	if e != nil {
		return nil, e
	}
	section := ""
	ci := -1
	for _, s := range lines {
		if a := sectionRE.FindStringSubmatch(s); a != nil {
			if len(a[1]) == 1 {
				section = a[2]
				ci = -1
			} else if section == "charts" && len(a[1]) == 2 {
				m.Presentation.Charts = append(m.Presentation.Charts, Chart{ID: a[2]})
				ci = len(m.Presentation.Charts) - 1
			}
			continue
		}
		if section == "detail" {
			if a := presetRE.FindStringSubmatch(s); a != nil {
				if _, ok := ranges[a[2]]; !ok {
					return nil, fmt.Errorf("unsupported range")
				}
				m.Presentation.Detail = append(m.Presentation.Detail, M{"title": a[1], "range": a[2]})
				continue
			}
		}
		k, v, ok := keyval(s)
		if !ok {
			continue
		}
		if ci >= 0 {
			c := &m.Presentation.Charts[ci]
			switch k {
			case "menu":
				c.Menu = strptr(v)
			case "title":
				c.Title = strptr(v)
			case "format":
				c.Format = strptr(v)
			case "sorter":
				a := sorterRE.FindStringSubmatch(v)
				if a == nil {
					return nil, fmt.Errorf("unsupported sorter")
				}
				c.Limit, _ = strconv.Atoi(a[2])
				if c.Limit < 1 || c.Limit > 20 {
					return nil, fmt.Errorf("invalid sorter limit")
				}
				c.Metric = map[string]string{"StdDev": "stddev", "Max": "max", "Loss": "loss", "Median": "median"}[a[1]]
				c.Unit = "ms"
				if c.Metric == "loss" {
					c.Unit = "percent"
				}
				m.ChartLimits[c.ID] = c.Limit
			}
		} else if section == "overview" && k == "range" {
			var ok bool
			m.Presentation.Overview, ok = ranges[v]
			if !ok {
				return nil, fmt.Errorf("unsupported overview")
			}
		}
	}
	for _, c := range m.Presentation.Charts {
		if c.Metric == "" {
			return nil, fmt.Errorf("incomplete chart")
		}
	}
	return m, nil
}
