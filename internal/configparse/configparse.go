// Package configparse implements the text-level syntax of SmokePing's
// Config::Grammar configuration reader.
//
// The behaviour intentionally follows lib/Config/Grammar.pm:
//
//   - leading and trailing whitespace is trimmed,
//   - '#' starts a comment anywhere on the line (even inside quotes),
//   - a trailing backslash joins the next physical line with one space; the
//     continuation line is trimmed but comments are not stripped a second time,
//   - "@include file" reads another file relative to the including file,
//   - "@define name value" replaces literal occurrences of name in following
//     lines (Config::Grammar uses a regular expression; literal replacement is
//     deliberately safer here),
//   - "*** Name ***" and "+ Name" / "++ Name" introduce sections.
//
// The package only handles lines, not SmokePing's grammar tree. Callers apply
// the section/variable/table semantics they need.
package configparse

import (
	"fmt"
	"path/filepath"
	"sort"
	"strings"
	"unicode"
	"unicode/utf8"
)

// Limits bounds an expansion so hostile or accidental include chains cannot
// exhaust memory or file descriptors.
type Limits struct {
	MaxDepth int
	MaxFiles int
	MaxBytes int64
	MaxLine  int
}

// DefaultLimits are conservative values for SmokePing configuration files.
var DefaultLimits = Limits{
	MaxDepth: 16,
	MaxFiles: 64,
	MaxBytes: 8 << 20,
	MaxLine:  1 << 20,
}

func (l Limits) normalized() Limits {
	if l.MaxDepth <= 0 {
		l.MaxDepth = DefaultLimits.MaxDepth
	}
	if l.MaxFiles <= 0 {
		l.MaxFiles = DefaultLimits.MaxFiles
	}
	if l.MaxBytes <= 0 {
		l.MaxBytes = DefaultLimits.MaxBytes
	}
	if l.MaxLine <= 0 {
		l.MaxLine = DefaultLimits.MaxLine
	}
	return l
}

// Source is one already-loaded configuration file.
type Source struct {
	// Name is the path shown in diagnostics. The loader receives it as the
	// "from" argument so relative includes can be resolved.
	Name string
	Data []byte
}

// Loader loads an included file. It must resolve spec relative to from (or
// reject it), enforce its own filesystem sandbox, and return a canonical name
// used for cycle detection. Returning SkipInclude means "not present, ignore".
type Loader func(spec, from string) (name string, data []byte, canonical string, err error)

// SkipInclude can be returned by a Loader to make an include a no-op.
var SkipInclude = fmt.Errorf("skip include")

// Line is a logical configuration line after comments, continuations, defines
// and includes have been applied.
type Line struct {
	File   string
	Number int
	// Text is trimmed and has no trailing comment.
	Text string
}

// Error is a configuration syntax error tied to a file and physical line.
type Error struct {
	File string
	Line int
	Msg  string
}

func (e *Error) Error() string {
	if e.File == "" {
		return e.Msg
	}
	if e.Line <= 0 {
		return e.File + ": " + e.Msg
	}
	return fmt.Sprintf("%s, line %d: %s", e.File, e.Line, e.Msg)
}

func errAt(file string, line int, format string, args ...any) error {
	return &Error{File: file, Line: line, Msg: fmt.Sprintf(format, args...)}
}

// Expand reads root plus any files requested with @include and returns the
// resulting logical lines. The root file itself is not counted against the
// include depth or file budget, but its size is counted against MaxBytes.
func Expand(root Source, load Loader, limits Limits) ([]Line, error) {
	limits = limits.normalized()
	if load == nil {
		load = func(spec, from string) (string, []byte, string, error) {
			return "", nil, "", errAt(from, 0, "@include is not allowed here")
		}
	}
	if len(root.Data) == 0 {
		return nil, nil
	}
	if int64(len(root.Data)) > limits.MaxBytes {
		return nil, errAt(root.Name, 0, "configuration file too large")
	}
	e := &expander{load: load, limits: limits, defines: map[string]string{}, definesSorted: true, active: map[string]bool{}}
	// The root is already open; cycle protection is only needed for includes.
	e.active[root.Name] = true
	e.bytes = int64(len(root.Data))
	lines, err := e.file(root)
	delete(e.active, root.Name)
	return lines, err
}

type expander struct {
	load    Loader
	limits  Limits
	files   int
	bytes   int64
	defines map[string]string
	// defineKeys holds the define names in replacement order. It is reused
	// across lines and only re-sorted after a new define is declared.
	defineKeys    []string
	definesSorted bool
	active        map[string]bool
	depth         int
}

func (e *expander) file(src Source) ([]Line, error) {
	if len(src.Data) > e.limits.MaxLine && !strings.Contains(string(src.Data), "\n") {
		return nil, errAt(src.Name, 1, "configuration line too long")
	}
	if !utf8.Valid(src.Data) {
		return nil, errAt(src.Name, 0, "configuration is not valid UTF-8")
	}
	if strings.IndexByte(string(src.Data), 0) >= 0 {
		return nil, errAt(src.Name, 0, "configuration contains NUL bytes")
	}

	physical := splitLines(string(src.Data))
	out := make([]Line, 0, len(physical))
	for i := 0; i < len(physical); i++ {
		start := i + 1
		s := strings.TrimSpace(physical[i])
		s = stripComment(s)
		if s == "" {
			continue
		}
		for strings.HasSuffix(s, `\`) {
			s = strings.TrimSuffix(s, `\`)
			if i+1 >= len(physical) {
				break
			}
			i++
			next := strings.TrimSpace(physical[i])
			if len(next) > e.limits.MaxLine {
				return nil, errAt(src.Name, i+1, "configuration line too long")
			}
			s += " " + next
		}
		s = strings.TrimSpace(s)
		if s == "" {
			continue
		}
		if len(s) > e.limits.MaxLine {
			return nil, errAt(src.Name, start, "configuration line too long")
		}

		if spec, ok := includeSpec(s); ok {
			if e.depth+1 > e.limits.MaxDepth {
				return nil, errAt(src.Name, start, "include nesting too deep")
			}
			name, data, canonical, err := e.load(spec, src.Name)
			if err == SkipInclude {
				continue
			}
			if err != nil {
				return nil, errAt(src.Name, start, "cannot include %q: %v", spec, err)
			}
			if canonical == "" {
				canonical = name
			}
			if e.active[canonical] {
				return nil, errAt(src.Name, start, "include cycle involving %q", spec)
			}
			e.files++
			if e.files > e.limits.MaxFiles {
				return nil, errAt(src.Name, start, "too many included files")
			}
			e.bytes += int64(len(data))
			if e.bytes > e.limits.MaxBytes {
				return nil, errAt(src.Name, start, "included configuration too large")
			}
			e.active[canonical] = true
			e.depth++
			lines, err := e.file(Source{Name: name, Data: data})
			e.depth--
			delete(e.active, canonical)
			if err != nil {
				return nil, err
			}
			out = append(out, lines...)
			continue
		}

		if key, value, ok := defineSpec(s); ok {
			if _, exists := e.defines[key]; !exists {
				e.defineKeys = append(e.defineKeys, key)
				e.definesSorted = false
			}
			e.defines[key] = value
			continue
		}

		s = e.applyDefines(s)
		if s == "" {
			continue
		}
		out = append(out, Line{File: src.Name, Number: start, Text: s})
	}
	return out, nil
}

func (e *expander) applyDefines(s string) string {
	if len(e.defineKeys) == 0 {
		return s
	}
	if !e.definesSorted {
		keys := e.defineKeys
		// Longest first makes replacement deterministic and avoids a short name
		// clobbering a longer name that shares its prefix.
		sort.Slice(keys, func(i, j int) bool {
			if len(keys[i]) != len(keys[j]) {
				return len(keys[i]) > len(keys[j])
			}
			return keys[i] < keys[j]
		})
		e.definesSorted = true
	}
	for _, k := range e.defineKeys {
		s = strings.ReplaceAll(s, k, e.defines[k])
	}
	return s
}

func splitLines(s string) []string {
	s = strings.ReplaceAll(s, "\r\n", "\n")
	s = strings.ReplaceAll(s, "\r", "\n")
	return strings.Split(s, "\n")
}

func stripComment(s string) string {
	if i := strings.IndexByte(s, '#'); i >= 0 {
		return strings.TrimRight(s[:i], " \t\v\f")
	}
	return s
}

func isSpace(b byte) bool { return b == ' ' || b == '\t' || b == '\v' || b == '\f' || b == '\r' }

// includeSpec mirrors /^\@include\s+["']?(.*)["']?$/.
func includeSpec(s string) (string, bool) {
	const prefix = "@include"
	if len(s) <= len(prefix) || s[:len(prefix)] != prefix {
		return "", false
	}
	rest := s[len(prefix):]
	if !isSpace(rest[0]) {
		return "", false
	}
	rest = strings.TrimSpace(rest)
	if rest == "" {
		return "", true
	}
	if rest[0] == '"' || rest[0] == '\'' {
		rest = rest[1:]
		if n := len(rest); n > 0 && (rest[n-1] == '"' || rest[n-1] == '\'') {
			rest = rest[:n-1]
		}
	}
	return strings.TrimSpace(rest), true
}

// defineSpec mirrors /^\@define\s+(\S+)\s+(.*)$/.
func defineSpec(s string) (string, string, bool) {
	const prefix = "@define"
	if len(s) <= len(prefix) || s[:len(prefix)] != prefix {
		return "", "", false
	}
	rest := s[len(prefix):]
	if !isSpace(rest[0]) {
		return "", "", false
	}
	rest = strings.TrimLeftFunc(rest, unicode.IsSpace)
	if rest == "" {
		return "", "", false
	}
	end := strings.IndexFunc(rest, unicode.IsSpace)
	if end <= 0 {
		return "", "", false
	}
	key := rest[:end]
	value := strings.TrimLeftFunc(rest[end:], unicode.IsSpace)
	if value == "" {
		return "", "", false
	}
	return key, value, true
}

// Section reports the depth implied by leading '+' characters and the
// remaining section name. Config::Grammar treats "***" as level 1 and a
// single '+' as level 2, so callers add one to depth when comparing.
func Section(s string) (depth int, name string, ok bool) {
	for depth < len(s) && s[depth] == '+' {
		depth++
	}
	if depth == 0 {
		return 0, "", false
	}
	return depth, strings.TrimSpace(s[depth:]), true
}

// IsHeader reports whether s starts like a "***" header.
func IsHeader(s string) bool { return strings.HasPrefix(s, "***") }

// Header extracts a "*** Name ***" header.
func Header(s string) (string, bool) {
	if !strings.HasPrefix(s, "***") || len(s) < 6 || !strings.HasSuffix(s, "***") {
		return "", false
	}
	return strings.TrimSpace(s[3 : len(s)-3]), true
}

// KeyValue splits "key = value". SmokePing keys never contain '=', so the
// first '=' is the separator; callers validate the key with ValidKey.
func KeyValue(s string) (key, value string, ok bool) {
	eq := strings.IndexByte(s, '=')
	if eq < 0 {
		return "", "", false
	}
	key = strings.TrimRightFunc(s[:eq], unicode.IsSpace)
	if key == "" || strings.IndexFunc(key, unicode.IsSpace) >= 0 {
		return "", "", false
	}
	return key, strings.TrimLeftFunc(s[eq+1:], unicode.IsSpace), true
}

// ValidKey accepts the key shapes used by SmokePing and by slave overrides.
func ValidKey(s string) bool {
	if s == "" || len(s) > 256 {
		return false
	}
	for _, r := range s {
		if r >= 'a' && r <= 'z' || r >= 'A' && r <= 'Z' || r >= '0' && r <= '9' || r == '_' || r == '-' || r == '.' {
			continue
		}
		return false
	}
	return true
}

// SplitFields implements Config::Grammar::_quotesplit. Fields may be wrapped in
// single or double quotes; backslash escapes the next character. Quoted fields
// may contain whitespace.
func SplitFields(line string) ([]string, error) {
	line = strings.TrimSpace(line)
	var out []string
	for i := 0; i < len(line); {
		if line[i] == '"' || line[i] == '\'' {
			q := line[i]
			var b strings.Builder
			j := i + 1
			closed := false
			for j < len(line) {
				if line[j] == '\\' && j+1 < len(line) {
					b.WriteByte(line[j+1])
					j += 2
					continue
				}
				if line[j] == q {
					closed = true
					j++
					break
				}
				b.WriteByte(line[j])
				j++
			}
			if closed {
				out = append(out, b.String())
				i = j
				for i < len(line) && isSpace(line[i]) {
					i++
				}
				continue
			}
		}
		var b strings.Builder
		j := i
		for j < len(line) {
			if line[j] == '\\' && j+1 < len(line) {
				b.WriteByte(line[j+1])
				j += 2
				continue
			}
			if isSpace(line[j]) {
				break
			}
			b.WriteByte(line[j])
			j++
		}
		if j == i {
			return nil, fmt.Errorf("internal parser error for %q", line)
		}
		out = append(out, b.String())
		i = j
		for i < len(line) && isSpace(line[i]) {
			i++
		}
	}
	return out, nil
}

// IncludePath resolves an include specification into a clean path relative to
// root. Absolute includes under "/config/" are mapped into root (the deployed
// container uses /config as its configuration root). Other absolute includes
// are accepted only when they are already inside root.
func IncludePath(spec, from, root string) (string, error) {
	spec = strings.TrimSpace(spec)
	if spec == "" {
		return "", fmt.Errorf("empty include path")
	}
	if strings.ContainsRune(spec, 0) {
		return "", fmt.Errorf("invalid include path")
	}
	root = filepath.Clean(root)
	var rel string
	if filepath.IsAbs(spec) {
		if spec == "/config" || strings.HasPrefix(spec, "/config/") {
			rel = strings.TrimPrefix(spec, "/config/")
		} else if within(root, spec) {
			r, err := filepath.Rel(root, spec)
			if err != nil {
				return "", err
			}
			rel = r
		} else {
			return "", fmt.Errorf("include path is outside the configuration root")
		}
	} else {
		dir := filepath.Dir(from)
		if dir == "." {
			dir = ""
		}
		rel = filepath.Join(dir, spec)
	}
	rel = filepath.Clean(rel)
	if rel == "." || rel == ".." || strings.HasPrefix(rel, ".."+string(filepath.Separator)) || filepath.IsAbs(rel) {
		return "", fmt.Errorf("include path is outside the configuration root")
	}
	for _, part := range strings.Split(filepath.ToSlash(rel), "/") {
		if part == "" || part == "." || part == ".." || len(part) > 255 {
			return "", fmt.Errorf("invalid include path")
		}
		for _, r := range part {
			if r >= 'a' && r <= 'z' || r >= 'A' && r <= 'Z' || r >= '0' && r <= '9' || r == '_' || r == '-' || r == '.' {
				continue
			}
			return "", fmt.Errorf("invalid include path")
		}
	}
	return rel, nil
}

func within(root, path string) bool {
	rel, err := filepath.Rel(root, path)
	return err == nil && rel != ".." && !strings.HasPrefix(rel, ".."+string(filepath.Separator)) && !filepath.IsAbs(rel)
}
