package reader

import (
	"fmt"
	"io"
	"math"
	"os"
	"path/filepath"
	"regexp"
	"strconv"
	"strings"

	"github.com/gengyue2468/smokeping.uk/internal/configparse"
)

type M = map[string]any

// ranges is the stable set advertised to clients. Configuration may use any
// [smhdwy] range for presentation; history still exposes these shortcuts.
var ranges = map[string]int64{"3h": 10800, "10h": 36000, "30h": 108000, "10d": 864000, "360d": 31104000}

var ident = regexp.MustCompile(`^[A-Za-z0-9_-]+$`)
var sourceRE = regexp.MustCompile(`^[A-Za-z0-9_.-]+$`)
var targetRE = regexp.MustCompile(`^[A-Za-z0-9_-]+(?:\.[A-Za-z0-9_-]+)*$`)
var rangeRE = regexp.MustCompile(`^(\d+)([smhdwy])$`)
var sorterRE = regexp.MustCompile(`^([A-Za-z][A-Za-z0-9_]*)\s*\((.*)\)$`)
var colorRE = regexp.MustCompile(`^[a-fA-F0-9]{6}$`)

const maxConfigFile = 4 << 20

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

func lineErr(l configparse.Line, format string, args ...any) error {
	msg := fmt.Sprintf(format, args...)
	if l.File == "" {
		return fmt.Errorf("%s", msg)
	}
	if l.Number <= 0 {
		return fmt.Errorf("%s: %s", l.File, msg)
	}
	return fmt.Errorf("%s, line %d: %s", l.File, l.Number, msg)
}

// loadConfig expands includes/defines and comments using the same rules as
// Config::Grammar. Include paths are confined to the configuration root and
// symlinked configuration components are refused.
func loadConfig(dir, name string) ([]configparse.Line, error) {
	root, err := filepath.Abs(dir)
	if err != nil {
		return nil, err
	}
	root, err = filepath.EvalSymlinks(root)
	if err != nil {
		return nil, err
	}
	read := func(rel string) ([]byte, error) {
		p := filepath.Join(root, filepath.FromSlash(rel))
		resolved, err := filepath.EvalSymlinks(p)
		if err != nil {
			return nil, err
		}
		if resolved != p {
			return nil, fmt.Errorf("symlink in configuration path")
		}
		info, err := os.Lstat(resolved)
		if err != nil {
			return nil, err
		}
		if !info.Mode().IsRegular() {
			return nil, fmt.Errorf("not a regular configuration file")
		}
		if info.Size() > maxConfigFile {
			return nil, fmt.Errorf("configuration file too large")
		}
		f, err := os.Open(resolved)
		if err != nil {
			return nil, err
		}
		defer f.Close()
		b, err := io.ReadAll(io.LimitReader(f, maxConfigFile+1))
		if err != nil {
			return nil, err
		}
		if len(b) > maxConfigFile {
			return nil, fmt.Errorf("configuration file too large")
		}
		return b, nil
	}
	raw, err := read(name)
	if err != nil {
		return nil, err
	}
	loader := func(spec, from string) (string, []byte, string, error) {
		rel, err := configparse.IncludePath(spec, from, root)
		if err != nil {
			return "", nil, "", err
		}
		b, err := read(rel)
		if os.IsNotExist(err) && rel == "pathnames" {
			// Debian/container configurations commonly include this file only
			// for distribution-specific paths. Older snapshots omitted it.
			return "", nil, "", configparse.SkipInclude
		}
		if err != nil {
			return "", nil, "", err
		}
		return filepath.ToSlash(rel), b, rel, nil
	}
	return configparse.Expand(configparse.Source{Name: name, Data: raw}, loader, configparse.DefaultLimits)
}

func parseRange(s string) (int64, error) {
	m := rangeRE.FindStringSubmatch(s)
	if m == nil || len(m[1]) > 12 {
		return 0, fmt.Errorf("invalid range")
	}
	n, err := strconv.ParseInt(m[1], 10, 64)
	if err != nil {
		return 0, fmt.Errorf("invalid range")
	}
	var unit int64
	switch m[2] {
	case "s":
		unit = 1
	case "m":
		unit = 60
	case "h":
		unit = 3600
	case "d":
		unit = 86400
	case "w":
		unit = 604800
	case "y":
		unit = 31536000
	default:
		return 0, fmt.Errorf("invalid range")
	}
	if n > math.MaxInt64/unit {
		return 0, fmt.Errorf("invalid range")
	}
	return n * unit, nil
}

type varScope struct {
	values map[string]string
	set    map[string]bool
}

func newVarScope() *varScope {
	return &varScope{values: map[string]string{}, set: map[string]bool{}}
}

func (s *varScope) assign(l configparse.Line, key, value string) error {
	if s.set[key] {
		return lineErr(l, "variable %q already defined", key)
	}
	s.set[key] = true
	s.values[key] = value
	return nil
}

func (s *varScope) get(key string) (string, bool) {
	v, ok := s.values[key]
	return v, ok
}

type targetScope struct {
	inherited map[string]string
	explicit  map[string]bool
}

func newTargetScope() *targetScope {
	return &targetScope{inherited: map[string]string{}, explicit: map[string]bool{}}
}

func inheritable(key string) bool {
	switch key {
	case "probe", "slaves", "nomasterpoll", "alerts", "alertee", "menuextra", "pings", "step":
		return true
	}
	return false
}

func assignTarget(l configparse.Line, s *targetScope, key, value string) error {
	if s.explicit[key] {
		return lineErr(l, "variable %q already defined", key)
	}
	s.explicit[key] = true
	if inheritable(key) {
		s.inherited[key] = value
	}
	return nil
}

func checkHeader(l configparse.Line, want string) error {
	if !configparse.IsHeader(l.Text) {
		return lineErr(l, "invalid configuration line")
	}
	name, ok := configparse.Header(l.Text)
	if !ok {
		return lineErr(l, "malformed section header")
	}
	if name != want {
		return lineErr(l, "unexpected section %q in %s", name, want)
	}
	return nil
}

func parseConfig(dir string) (*Manifest, error) {
	m := &Manifest{Version: 1, Ranges: ranges, Sources: []Source{{ID: "master", Name: "Master"}}, Targets: []Node{{ID: "", Menu: "Top", Title: "SmokePing"}}, Archives: []Archive{}, ChartLimits: map[string]int{}, Presentation: Presentation{Overview: 36000, Detail: []M{}, Charts: []Chart{}}}

	db := newVarScope()
	lines, err := loadConfig(dir, "Database")
	if err != nil {
		return nil, err
	}
	skipDatabase := false
	for _, l := range lines {
		if configparse.IsHeader(l.Text) {
			if err = checkHeader(l, "Database"); err != nil {
				return nil, err
			}
			skipDatabase = false
			continue
		}
		if depth, name, ok := configparse.Section(l.Text); ok {
			// InfluxDB is a valid Database subsection but its credentials are
			// never part of the public snapshot.
			if depth == 1 && name == "InfluxDB" {
				skipDatabase = true
				continue
			}
			if skipDatabase {
				continue
			}
			return nil, lineErr(l, "unexpected subsection in Database")
		}
		if skipDatabase {
			continue
		}
		if key, value, ok := configparse.KeyValue(l.Text); ok {
			if !configparse.ValidKey(key) {
				return nil, lineErr(l, "invalid variable name %q", key)
			}
			if err = db.assign(l, key, value); err != nil {
				return nil, err
			}
			continue
		}
		fields, e := configparse.SplitFields(l.Text)
		if e != nil || len(fields) != 4 {
			return nil, lineErr(l, "invalid database table row")
		}
		if fields[0] != "AVERAGE" && fields[0] != "MIN" && fields[0] != "MAX" {
			return nil, lineErr(l, "invalid consolidation function")
		}
		xff, e := strconv.ParseFloat(fields[1], 64)
		if e != nil || !(xff > 0 && xff <= 1) {
			return nil, lineErr(l, "invalid xff")
		}
		st, e := strconv.ParseInt(fields[2], 10, 64)
		if e != nil || st < 1 {
			return nil, lineErr(l, "invalid archive steps")
		}
		rows, e := strconv.ParseInt(fields[3], 10, 64)
		if e != nil || rows < 1 {
			return nil, lineErr(l, "invalid archive rows")
		}
		if len(m.Archives) >= 256 {
			return nil, lineErr(l, "too many archives")
		}
		m.Archives = append(m.Archives, Archive{CF: fields[0], Steps: st, Rows: rows})
	}
	stepText, ok := db.get("step")
	if !ok {
		return nil, fmt.Errorf("missing step")
	}
	step, e := strconv.ParseInt(stepText, 10, 64)
	if e != nil || step < 1 || step > 3600 {
		return nil, fmt.Errorf("invalid step")
	}
	pingsText, ok := db.get("pings")
	if !ok {
		return nil, fmt.Errorf("missing pings")
	}
	pings, e := strconv.Atoi(pingsText)
	if e != nil || pings < 1 || pings > 100 || len(m.Archives) == 0 {
		return nil, fmt.Errorf("invalid pings or archives")
	}
	m.Step = step
	m.Pings = pings
	for i := range m.Archives {
		a := &m.Archives[i]
		if a.Steps > math.MaxInt64/step {
			return nil, fmt.Errorf("invalid resolution")
		}
		a.Resolution = a.Steps * step
		if a.Resolution <= 0 {
			return nil, fmt.Errorf("invalid resolution")
		}
	}

	general := newVarScope()
	lines, err = loadConfig(dir, "General")
	if err != nil {
		return nil, err
	}
	for _, l := range lines {
		if configparse.IsHeader(l.Text) {
			if err = checkHeader(l, "General"); err != nil {
				return nil, err
			}
			continue
		}
		if _, _, ok := configparse.Section(l.Text); ok {
			return nil, lineErr(l, "unexpected subsection in General")
		}
		key, value, ok := configparse.KeyValue(l.Text)
		if !ok || !configparse.ValidKey(key) {
			return nil, lineErr(l, "invalid General configuration line")
		}
		if err = general.assign(l, key, value); err != nil {
			return nil, err
		}
		if key == "display_name" {
			m.Sources[0].Name = value
		}
	}

	lines, err = loadConfig(dir, "Slaves")
	if err != nil {
		return nil, err
	}
	var slave *varScope
	var overrideVars *varScope
	slaveDepth := 0
	slide := -1
	seenSources := map[string]bool{"master": true}
	rootVars := newVarScope()
	for _, l := range lines {
		if configparse.IsHeader(l.Text) {
			if err = checkHeader(l, "Slaves"); err != nil {
				return nil, err
			}
			slave = nil
			overrideVars = nil
			slaveDepth = 0
			slide = -1
			continue
		}
		if depth, name, ok := configparse.Section(l.Text); ok {
			if name == "" {
				return nil, lineErr(l, "empty section name")
			}
			switch depth {
			case 1:
				if !sourceRE.MatchString(name) {
					return nil, lineErr(l, "invalid source name")
				}
				if seenSources[name] {
					return nil, lineErr(l, "duplicate source %q", name)
				}
				seenSources[name] = true
				if len(m.Sources) >= 32 {
					return nil, lineErr(l, "configuration too large")
				}
				m.Sources = append(m.Sources, Source{ID: name, Name: name})
				slide = len(m.Sources) - 1
				slave = newVarScope()
				overrideVars = nil
				slaveDepth = 1
			case 2:
				if slide < 0 {
					return nil, lineErr(l, "section nesting error")
				}
				if !ident.MatchString(name) {
					return nil, lineErr(l, "invalid subsection name")
				}
				// ++ override carries arbitrary override variables. They are not
				// part of the public snapshot, but must be accepted.
				if name != "override" {
					return nil, lineErr(l, "unsupported Slaves subsection %q", name)
				}
				slaveDepth = 2
				overrideVars = newVarScope()
				slave = nil
			default:
				return nil, lineErr(l, "section nesting error")
			}
			continue
		}
		key, value, ok := configparse.KeyValue(l.Text)
		if !ok || !configparse.ValidKey(key) {
			return nil, lineErr(l, "invalid Slaves configuration line")
		}
		if slide < 0 || slaveDepth != 1 {
			switch {
			case slaveDepth == 2 && overrideVars != nil:
				if err = overrideVars.assign(l, key, value); err != nil {
					return nil, err
				}
			default:
				if err = rootVars.assign(l, key, value); err != nil {
					return nil, err
				}
			}
			continue
		}
		if err = slave.assign(l, key, value); err != nil {
			return nil, err
		}
		src := &m.Sources[slide]
		switch key {
		case "display_name":
			src.Name = value
		case "color":
			if !colorRE.MatchString(value) {
				return nil, lineErr(l, "invalid source colour")
			}
			src.Color = strptr("#" + value)
		}
	}

	lines, err = loadConfig(dir, "Targets")
	if err != nil {
		return nil, err
	}
	scopes := []*targetScope{newTargetScope()}
	children := map[int]map[string]int{0: {}}
	path := []int{0}
	for _, l := range lines {
		if configparse.IsHeader(l.Text) {
			if err = checkHeader(l, "Targets"); err != nil {
				return nil, err
			}
			path = []int{0}
			continue
		}
		if depth, name, ok := configparse.Section(l.Text); ok {
			if name == "" || !ident.MatchString(name) {
				return nil, lineErr(l, "invalid target section name")
			}
			if depth > len(path) {
				return nil, lineErr(l, "section nesting error")
			}
			parent := path[depth-1]
			if _, exists := children[parent][name]; exists {
				return nil, lineErr(l, "section %q already exists", name)
			}
			id := name
			if m.Targets[parent].ID != "" {
				id = m.Targets[parent].ID + "." + name
			}
			pid := m.Targets[parent].ID
			idx := len(m.Targets)
			if idx >= 512 {
				return nil, lineErr(l, "configuration too large")
			}
			m.Targets = append(m.Targets, Node{ID: id, Parent: &pid, Menu: name, Title: name})
			children[idx] = map[string]int{}
			children[parent][name] = idx
			child := newTargetScope()
			for k, v := range scopes[parent].inherited {
				child.inherited[k] = v
			}
			scopes = append(scopes, child)
			path = append(path[:depth], idx)
			continue
		}
		key, value, ok := configparse.KeyValue(l.Text)
		if !ok || !configparse.ValidKey(key) {
			return nil, lineErr(l, "invalid Targets configuration line")
		}
		cur := path[len(path)-1]
		if err = assignTarget(l, scopes[cur], key, value); err != nil {
			return nil, err
		}
		n := &m.Targets[cur]
		switch key {
		case "menu":
			n.Menu = value
		case "title":
			n.Title = value
		case "remark":
			n.Remark = strptr(value)
		case "host":
			n.Host = strptr(value)
		case "lookup":
			n.Lookup = strptr(value)
		case "authoritative":
			n.Authoritative = strptr(value)
		case "require_noerror":
			n.RequireNoerror = strptr(value)
		case "multihost":
			return nil, lineErr(l, "unsupported target expression")
		}
	}

	known := map[string]bool{}
	for _, s := range m.Sources {
		known[s.ID] = true
	}
	for i := range m.Targets {
		n := &m.Targets[i]
		s := scopes[i]
		n.Step = step
		n.Pings = pings
		n.Sources = []string{}
		if v, ok := s.inherited["probe"]; ok {
			n.Probe = strptr(v)
		}
		if v, ok := s.inherited["step"]; ok {
			override, e := strconv.ParseInt(v, 10, 64)
			if e != nil || override < 1 || override > 3600 {
				return nil, fmt.Errorf("invalid step override for %s", n.ID)
			}
			n.Step = override
		}
		if v, ok := s.inherited["pings"]; ok {
			override, e := strconv.Atoi(v)
			if e != nil || override < 1 || override > 100 {
				return nil, fmt.Errorf("invalid pings override for %s", n.ID)
			}
			n.Pings = override
		}
		assigned := strings.Fields(s.inherited["slaves"])
		seen := map[string]bool{}
		var slaveSources []string
		for _, src := range assigned {
			if !sourceRE.MatchString(src) || !known[src] || src == "master" {
				return nil, fmt.Errorf("unknown source %q", src)
			}
			if seen[src] {
				continue
			}
			seen[src] = true
			slaveSources = append(slaveSources, src)
		}
		if n.Host != nil {
			if s.inherited["nomasterpoll"] != "yes" {
				n.Sources = append(n.Sources, "master")
			}
			n.Sources = append(n.Sources, slaveSources...)
		}
	}

	lines, err = loadConfig(dir, "Presentation")
	if err != nil {
		return nil, err
	}
	section := ""
	subsection := ""
	ci := -1
	rootP := newVarScope()
	sectionVars := map[string]*varScope{}
	chartSeen := map[string]bool{}
	topSeen := map[string]bool{}
	for _, l := range lines {
		if configparse.IsHeader(l.Text) {
			if err = checkHeader(l, "Presentation"); err != nil {
				return nil, err
			}
			section, subsection, ci = "", "", -1
			continue
		}
		if depth, name, ok := configparse.Section(l.Text); ok {
			if name == "" {
				return nil, lineErr(l, "empty section name")
			}
			switch depth {
			case 1:
				if !ident.MatchString(name) {
					return nil, lineErr(l, "invalid Presentation section name")
				}
				switch name {
				case "overview", "detail", "charts", "multihost", "hierarchies":
				default:
					return nil, lineErr(l, "unsupported Presentation section %q", name)
				}
				if topSeen[name] {
					return nil, lineErr(l, "section %q already exists", name)
				}
				topSeen[name] = true
				section, subsection, ci = name, "", -1
			case 2:
				if section == "charts" {
					if !ident.MatchString(name) {
						return nil, lineErr(l, "invalid chart name")
					}
					if chartSeen[name] {
						return nil, lineErr(l, "duplicate chart %q", name)
					}
					chartSeen[name] = true
					m.Presentation.Charts = append(m.Presentation.Charts, Chart{ID: name})
					ci = len(m.Presentation.Charts) - 1
				} else if section == "detail" && (name == "loss_colors" || name == "uptime_colors") {
					subsection = name
				} else if section == "hierarchies" && ident.MatchString(name) {
					// Alternative presentation hierarchies carry only display
					// metadata and do not affect the public data model. Each
					// hierarchy owns its variables, so every child may set a
					// title.
					subsection = name
				} else {
					return nil, lineErr(l, "unsupported Presentation subsection %q", name)
				}
			default:
				return nil, lineErr(l, "section nesting error")
			}
			continue
		}
		key, value, ok := configparse.KeyValue(l.Text)
		if ok {
			if !configparse.ValidKey(key) {
				return nil, lineErr(l, "invalid variable name %q", key)
			}
			scopeKey := section
			if section == "hierarchies" && subsection != "" {
				scopeKey = "hierarchies/" + subsection
			}
			scope := sectionVars[scopeKey]
			if scope == nil {
				scope = newVarScope()
				sectionVars[scopeKey] = scope
			}
			if ci < 0 {
				if section == "" {
					scope = rootP
				}
				if err = scope.assign(l, key, value); err != nil {
					return nil, err
				}
			} else {
				c := &m.Presentation.Charts[ci]
				chartScope := sectionVars["charts/"+c.ID]
				if chartScope == nil {
					chartScope = newVarScope()
					sectionVars["charts/"+c.ID] = chartScope
				}
				if key != "menu" && key != "title" && key != "format" && key != "sorter" {
					return nil, lineErr(l, "unknown chart variable %q", key)
				}
				if err = chartScope.assign(l, key, value); err != nil {
					return nil, err
				}
				switch key {
				case "menu":
					c.Menu = strptr(value)
				case "title":
					c.Title = strptr(value)
				case "format":
					c.Format = strptr(value)
				case "sorter":
					metric, unit, limit, e := parseSorter(value)
					if e != nil {
						return nil, lineErr(l, "%v", e)
					}
					c.Metric, c.Unit, c.Limit = metric, unit, limit
					m.ChartLimits[c.ID] = limit
				}
			}
			if ci < 0 && section == "overview" && key == "range" {
				seconds, e := parseRange(value)
				if e != nil {
					return nil, lineErr(l, "invalid overview range")
				}
				m.Presentation.Overview = seconds
			}
			continue
		}
		if section == "detail" {
			fields, e := configparse.SplitFields(l.Text)
			if e != nil {
				return nil, lineErr(l, "invalid detail table row")
			}
			switch subsection {
			case "":
				if len(fields) != 2 || fields[0] == "" {
					return nil, lineErr(l, "invalid detail table row")
				}
				seconds, e := parseRange(fields[1])
				if e != nil {
					return nil, lineErr(l, "invalid detail range")
				}
				m.Presentation.Detail = append(m.Presentation.Detail, M{"title": fields[0], "range": fields[1], "seconds": seconds})
			case "loss_colors", "uptime_colors":
				if len(fields) != 3 {
					return nil, lineErr(l, "invalid colour table row")
				}
			default:
				return nil, lineErr(l, "unexpected table row in Presentation")
			}
			continue
		}
		return nil, lineErr(l, "unexpected table row in Presentation")
	}
	for _, c := range m.Presentation.Charts {
		if c.Metric == "" || c.Limit < 1 {
			return nil, fmt.Errorf("incomplete chart %q", c.ID)
		}
	}
	return m, nil
}

func parseSorter(v string) (metric, unit string, limit int, err error) {
	m := sorterRE.FindStringSubmatch(strings.TrimSpace(v))
	if m == nil {
		return "", "", 0, fmt.Errorf("unsupported sorter")
	}
	switch m[1] {
	case "StdDev":
		metric, unit = "stddev", "ms"
	case "Max":
		metric, unit = "max", "ms"
	case "Median":
		metric, unit = "median", "ms"
	case "Loss":
		metric, unit = "loss", "percent"
	default:
		return "", "", 0, fmt.Errorf("unsupported sorter")
	}
	args := strings.Split(m[2], ",")
	for _, arg := range args {
		key, value, ok := strings.Cut(arg, "=>")
		if !ok || strings.TrimSpace(key) != "entries" {
			continue
		}
		n, e := strconv.Atoi(strings.TrimSpace(value))
		if e != nil || n < 1 || n > 20 {
			return "", "", 0, fmt.Errorf("invalid sorter limit")
		}
		limit = n
	}
	if limit == 0 {
		return "", "", 0, fmt.Errorf("missing sorter entries")
	}
	return metric, unit, limit, nil
}
