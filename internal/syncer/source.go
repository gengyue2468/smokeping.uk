// Package syncer implements the Linux SmokePing snapshot protocol.
package syncer

import (
	"archive/tar"
	"bytes"
	"compress/gzip"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"flag"
	"fmt"
	"io"
	"os"
	"path/filepath"
	"regexp"
	"sort"
	"strings"
	"sync"
	"syscall"
	"time"

	"github.com/gengyue2468/smokeping.uk/internal/configparse"
)

const maxConfig = 4 << 20
const maxRRD = 128 << 20
const maxBaseline = 16 << 20
const maxEntries = 100000
const maxTotal int64 = 100 * 1024 * 1024 * 1024

var configs = []string{"Database", "General", "Slaves", "Targets", "Presentation"}
var nameRE = regexp.MustCompile(`^[A-Za-z0-9_-]+$`)
var slaveRE = regexp.MustCompile(`^[A-Za-z0-9_.-]+$`)
var slaveCacheRE = regexp.MustCompile(`\.slave_cache[0-9]*$`)
var rrdRE = regexp.MustCompile(`^[A-Za-z0-9_-]+(~[A-Za-z0-9_.-]+)?\.rrd$`)
var archiveRE = regexp.MustCompile(`^(AVERAGE|MIN|MAX)\s+[\d.]+\s+\d+\s+\d+$`)
var rangeRE = regexp.MustCompile(`^\d+[smhdwy]$`)
var allowed = map[string]string{
	"Database": " step pings ", "General": " display_name ",
	"Slaves":       " display_name color ",
	"Targets":      " probe slaves nomasterpoll pings step menu title remark host lookup authoritative require_noerror ",
	"Presentation": " range menu title format sorter ",
}

// Run executes a sync subcommand.
func Run(args []string, in io.Reader, out io.Writer) error {
	if len(args) == 0 {
		return errors.New("expected source or pull subcommand")
	}
	if args[0] == "pull" {
		return runPull(args[1:], out)
	}
	if args[0] == "import" {
		return runImport(args[1:], out)
	}
	if args[0] != "source" {
		return errors.New("unknown subcommand")
	}
	f := flag.NewFlagSet("source", flag.ContinueOnError)
	f.SetOutput(io.Discard)
	config := f.String("config-dir", "", "")
	data := f.String("data-dir", "", "")
	if err := f.Parse(args[1:]); err != nil {
		return err
	}
	if *config == "" || *data == "" || f.NArg() != 0 {
		return errors.New("source requires --config-dir and --data-dir")
	}
	raw, err := io.ReadAll(io.LimitReader(in, maxBaseline+1))
	if err != nil {
		return err
	}
	if len(raw) > maxBaseline {
		return errors.New("baseline too large")
	}
	baseline := map[string]string{}
	if len(raw) > 0 {
		if err := json.Unmarshal(raw, &baseline); err != nil || baseline == nil {
			return errors.New("invalid baseline")
		}
	}
	if baseline[compressionKey] == "gzip-v1" {
		compressed := gzip.NewWriter(out)
		if err := produce(*config, *data, compressed, baseline); err != nil {
			return err
		}
		return compressed.Close()
	}
	return produce(*config, *data, out, baseline)
}

// openDir rejects symlinks in every component of an absolute path.
func openDir(path string) (*os.File, error) {
	abs, err := filepath.Abs(path)
	if err != nil {
		return nil, err
	}
	fd, err := syscall.Open("/", syscall.O_RDONLY|syscall.O_DIRECTORY|syscall.O_CLOEXEC, 0)
	if err != nil {
		return nil, err
	}
	for _, part := range strings.Split(strings.TrimPrefix(abs, "/"), "/") {
		if part == "" {
			continue
		}
		next, e := syscall.Openat(fd, part, syscall.O_RDONLY|syscall.O_DIRECTORY|syscall.O_NOFOLLOW|syscall.O_CLOEXEC, 0)
		syscall.Close(fd)
		if e != nil {
			return nil, e
		}
		fd = next
	}
	return os.NewFile(uintptr(fd), abs), nil
}

func openAt(root *os.File, parts []string) (*os.File, error) {
	fd, err := syscall.Dup(int(root.Fd()))
	if err != nil {
		return nil, err
	}
	for i, p := range parts {
		flags := syscall.O_RDONLY | syscall.O_NOFOLLOW | syscall.O_CLOEXEC | syscall.O_NONBLOCK
		if i != len(parts)-1 {
			flags |= syscall.O_DIRECTORY
		}
		next, e := syscall.Openat(fd, p, flags, 0)
		syscall.Close(fd)
		if e != nil {
			return nil, e
		}
		fd = next
	}
	f := os.NewFile(uintptr(fd), "input")
	st, err := f.Stat()
	if err != nil {
		f.Close()
		return nil, err
	}
	if !st.Mode().IsRegular() {
		f.Close()
		return nil, errors.New("not a regular file")
	}
	return f, nil
}

func readConfigs(root *os.File) (map[string][]byte, error) {
	result := make(map[string][]byte)
	for _, name := range configs {
		f, err := openAt(root, []string{name})
		if err != nil {
			return nil, err
		}
		b, err := io.ReadAll(io.LimitReader(f, maxConfig+1))
		f.Close()
		if err != nil {
			return nil, err
		}
		if len(b) > maxConfig {
			return nil, errors.New("config too large")
		}
		result[name] = b
	}
	return result, nil
}

// expandConfig applies the same include/define/comment/continuation rules as
// Config::Grammar, but confines includes to the configuration root and refuses
// symlinked components.
func expandConfig(root *os.File, rootPath, name string, raw []byte) ([]configparse.Line, error) {
	loader := func(spec, from string) (string, []byte, string, error) {
		rel, err := configparse.IncludePath(spec, from, rootPath)
		if err != nil {
			return "", nil, "", err
		}
		f, err := openAt(root, strings.Split(rel, "/"))
		if err != nil {
			if errors.Is(err, syscall.ENOENT) && rel == "pathnames" {
				return "", nil, "", configparse.SkipInclude
			}
			return "", nil, "", err
		}
		defer f.Close()
		b, err := io.ReadAll(io.LimitReader(f, maxConfig+1))
		if err != nil {
			return "", nil, "", err
		}
		if len(b) > maxConfig {
			return "", nil, "", errors.New("config too large")
		}
		return rel, b, rel, nil
	}
	return configparse.Expand(configparse.Source{Name: name, Data: raw}, loader, configparse.DefaultLimits)
}

func quoteField(s string) string {
	return `"` + strings.NewReplacer(`\`, `\\`, `"`, `\"`).Replace(s) + `"`
}

// filterPublic re-emits only the directives the reader understands. It never
// forwards credentials or unknown syntax.
func filterPublic(name string, lines []configparse.Line) ([]byte, error) {
	var out []string
	section := ""
	subsection := ""
	skip := false
	for _, l := range lines {
		line := l.Text
		if configparse.IsHeader(line) {
			header, ok := configparse.Header(line)
			if !ok {
				return nil, fmt.Errorf("%s, line %d: malformed section header", l.File, l.Number)
			}
			if header != name {
				return nil, fmt.Errorf("%s, line %d: unexpected section %q", l.File, l.Number, header)
			}
			section, subsection, skip = "", "", false
			continue
		}
		if depth, sname, ok := configparse.Section(line); ok {
			validName := nameRE.MatchString(sname)
			if name == "Slaves" {
				validName = slaveRE.MatchString(sname)
			}
			if sname == "" || !validName {
				return nil, fmt.Errorf("%s, line %d: invalid section name", l.File, l.Number)
			}
			if name == "Database" || name == "General" {
				if name == "Database" && depth == 1 && sname == "InfluxDB" {
					// Valid but contains credentials; never publish it.
					skip = true
					continue
				}
				if name == "Database" && skip {
					continue
				}
				return nil, fmt.Errorf("%s, line %d: unexpected subsection", l.File, l.Number)
			}
			switch name {
			case "Presentation":
				if depth == 1 {
					switch sname {
					case "overview", "detail", "charts":
						section, subsection, skip = sname, "", false
					case "multihost", "hierarchies":
						// Valid SmokePing sections with no public data.
						section, subsection, skip = sname, "", true
					default:
						return nil, fmt.Errorf("%s, line %d: unsupported Presentation section", l.File, l.Number)
					}
					if skip {
						continue
					}
				} else if depth == 2 {
					if skip {
						continue
					}
					if section == "charts" {
						subsection = "chart"
					} else if section == "detail" && (sname == "loss_colors" || sname == "uptime_colors") {
						subsection = sname
					} else {
						return nil, fmt.Errorf("%s, line %d: unsupported Presentation subsection", l.File, l.Number)
					}
				} else {
					return nil, fmt.Errorf("%s, line %d: section nesting error", l.File, l.Number)
				}
			}
			out = append(out, line)
			continue
		}
		if key, _, ok := configparse.KeyValue(line); ok {
			if !configparse.ValidKey(key) {
				return nil, fmt.Errorf("%s, line %d: invalid variable name", l.File, l.Number)
			}
			if skip {
				continue
			}
			if strings.Contains(allowed[name], " "+key+" ") {
				out = append(out, line)
			}
			continue
		}
		if skip {
			continue
		}
		fields, err := configparse.SplitFields(line)
		if err != nil {
			return nil, fmt.Errorf("%s, line %d: invalid table row", l.File, l.Number)
		}
		switch name {
		case "Database":
			if len(fields) != 4 || !archiveRE.MatchString(strings.Join(fields, " ")) {
				return nil, fmt.Errorf("%s, line %d: invalid archive row", l.File, l.Number)
			}
			out = append(out, strings.Join(fields, " "))
		case "Presentation":
			if section == "detail" && subsection == "" {
				if len(fields) != 2 || fields[0] == "" || !rangeRE.MatchString(fields[1]) {
					return nil, fmt.Errorf("%s, line %d: invalid detail row", l.File, l.Number)
				}
				out = append(out, quoteField(fields[0])+" "+fields[1])
			} else if section == "detail" && (subsection == "loss_colors" || subsection == "uptime_colors") {
				if len(fields) != 3 {
					return nil, fmt.Errorf("%s, line %d: invalid colour row", l.File, l.Number)
				}
			} else {
				return nil, fmt.Errorf("%s, line %d: unexpected table row", l.File, l.Number)
			}
		default:
			return nil, fmt.Errorf("%s, line %d: unexpected table row", l.File, l.Number)
		}
	}
	return []byte(strings.Join(out, "\n") + "\n"), nil
}

func scan(root *os.File) ([]string, error) {
	return scanLimit(root, 0)
}

// scanLimit bounds collected regular-file names; zero means no file-count limit.
func scanLimit(root *os.File, limit int) ([]string, error) {
	var result []string
	var walk func(*os.File, string) error
	walk = func(dir *os.File, prefix string) error {
		// Reopen rather than dup: duplicated descriptors share the directory offset.
		fd, err := syscall.Openat(int(dir.Fd()), ".", syscall.O_RDONLY|syscall.O_DIRECTORY|syscall.O_CLOEXEC, 0)
		if err != nil {
			return err
		}
		d := os.NewFile(uintptr(fd), "directory")
		defer d.Close()
		for {
			entries, readErr := d.ReadDir(256)
			if readErr != nil && readErr != io.EOF {
				return readErr
			}
			for _, entry := range entries {
				name := entry.Name()
				path := prefix + name
				if prefix == "" && entry.IsDir() && name == "__sortercache" {
					continue
				}
				if entry.Type().IsRegular() && slaveCacheRE.MatchString(name) {
					continue
				}
				if entry.IsDir() && nameRE.MatchString(name) {
					child, err := syscall.Openat(int(dir.Fd()), name, syscall.O_RDONLY|syscall.O_DIRECTORY|syscall.O_NOFOLLOW|syscall.O_CLOEXEC, 0)
					if err != nil {
						return err
					}
					f := os.NewFile(uintptr(child), "directory")
					err = walk(f, path+"/")
					f.Close()
					if err != nil {
						return err
					}
				} else if entry.Type().IsRegular() && rrdRE.MatchString(name) {
					if limit > 0 && len(result) >= limit {
						return errors.New("file count limit exceeded")
					}
					// produce() reopens every listed file with O_NOFOLLOW and
					// verifies it is regular, so no extra open is needed here.
					result = append(result, path)
				} else {
					return fmt.Errorf("unsupported data entry: %s", path)
				}
			}
			if readErr == io.EOF {
				break
			}
		}
		return nil
	}
	if err := walk(root, ""); err != nil {
		return nil, err
	}
	sort.Strings(result)
	return result, nil
}

var copyPool = sync.Pool{New: func() any {
	b := make([]byte, 1<<20)
	return &b
}}

func copySized(dst io.Writer, src io.Reader, size int64) (int64, error) {
	bp := copyPool.Get().(*[]byte)
	defer copyPool.Put(bp)
	n, err := io.CopyBuffer(dst, io.LimitReader(src, size), *bp)
	if err != nil {
		return n, err
	}
	if n != size {
		return n, errors.New("short read")
	}
	return n, nil
}

func lockRead(f *os.File) (func(), error) {
	lock := syscall.Flock_t{Type: syscall.F_RDLCK, Whence: 0, Start: 0, Len: 0}
	var err error
	for attempt := 0; attempt < 8; attempt++ {
		err = syscall.FcntlFlock(f.Fd(), syscall.F_SETLK, &lock)
		if err == nil {
			break
		}
		if err != syscall.EAGAIN && err != syscall.EACCES {
			return nil, err
		}
		if attempt < 7 {
			time.Sleep(100 * time.Millisecond)
		}
	}
	if err != nil {
		return nil, err
	}
	return func() { lock.Type = syscall.F_UNLCK; _ = syscall.FcntlFlock(f.Fd(), syscall.F_SETLK, &lock) }, nil
}

// emitRRD hashes the RRD under a reader lock. Unchanged files become a reuse
// token; changed files are read a second time (from the page cache) straight
// into the tar stream. This removes the temporary spool file entirely.
func emitRRD(t *tar.Writer, f *os.File, name, baseline string) error {
	return emitRRDWithDelta(t, f, name, baseline, "")
}

func emitRRDWithDelta(t *tar.Writer, f *os.File, name, baseline, signature string) error {
	unlock, err := lockRead(f)
	if err != nil {
		return err
	}
	defer unlock()
	var before, mid, after syscall.Stat_t
	if err = syscall.Fstat(int(f.Fd()), &before); err != nil {
		return err
	}
	if before.Size <= 0 || before.Size > maxRRD {
		return errors.New("invalid RRD size")
	}
	h := sha256.New()
	if _, err = copySized(h, f, before.Size); err != nil {
		return err
	}
	if err = syscall.Fstat(int(f.Fd()), &mid); err != nil {
		return err
	}
	if before.Size != mid.Size || before.Mtim != mid.Mtim || before.Ctim != mid.Ctim {
		return errors.New("RRD changed during read")
	}
	digest := hex.EncodeToString(h.Sum(nil))
	if baseline == digest {
		return add(t, "reuse/"+name, strings.NewReader(digest), int64(len(digest)))
	}
	if signature != "" {
		emitted, e := emitDelta(t, f, name, baseline, digest, signature, before.Size)
		if e != nil {
			return e
		}
		if emitted {
			if err = syscall.Fstat(int(f.Fd()), &after); err != nil {
				return err
			}
			if before.Size != after.Size || before.Mtim != after.Mtim || before.Ctim != after.Ctim {
				return errors.New("RRD changed during read")
			}
			return nil
		}
	}
	if _, err = f.Seek(0, io.SeekStart); err != nil {
		return err
	}
	if err = t.WriteHeader(&tar.Header{Name: "data/" + name, Mode: 0600, Size: before.Size}); err != nil {
		return err
	}
	if _, err = copySized(t, f, before.Size); err != nil {
		return err
	}
	if err = syscall.Fstat(int(f.Fd()), &after); err != nil {
		return err
	}
	if before.Size != after.Size || before.Mtim != after.Mtim || before.Ctim != after.Ctim {
		return errors.New("RRD changed during read")
	}
	return nil
}

func add(t *tar.Writer, name string, r io.Reader, size int64) error {
	if err := t.WriteHeader(&tar.Header{Name: name, Mode: 0600, Size: size}); err != nil {
		return err
	}
	_, err := io.CopyN(t, r, size)
	return err
}

func produce(configDir, dataDir string, out io.Writer, baseline map[string]string) error {
	rootPath, err := filepath.Abs(configDir)
	if err != nil {
		return err
	}
	c, err := openDir(configDir)
	if err != nil {
		return err
	}
	defer c.Close()
	d, err := openDir(dataDir)
	if err != nil {
		return err
	}
	defer d.Close()
	raw, err := readConfigs(c)
	if err != nil {
		return err
	}
	public := map[string][]byte{}
	for _, name := range configs {
		lines, err := expandConfig(c, rootPath, name, raw[name])
		if err != nil {
			return err
		}
		public[name], err = filterPublic(name, lines)
		if err != nil {
			return err
		}
	}
	files, err := scan(d)
	if err != nil {
		return err
	}
	if len(files) == 0 {
		return errors.New("no RRD files")
	}
	t := tar.NewWriter(out)
	for _, name := range configs {
		b := public[name]
		if err := add(t, "config/"+name, bytes.NewReader(b), int64(len(b))); err != nil {
			return err
		}
	}
	for _, name := range files {
		f, err := openAt(d, strings.Split(name, "/"))
		if err != nil {
			return err
		}
		err = emitRRDWithDelta(t, f, name, baseline[name], baseline[deltaPrefix+name])
		f.Close()
		if err != nil {
			return err
		}
	}
	after, err := readConfigs(c)
	if err != nil {
		return err
	}
	for _, name := range configs {
		if !bytes.Equal(raw[name], after[name]) {
			return errors.New("configuration changed during capture")
		}
	}
	next, err := scan(d)
	if err != nil {
		return err
	}
	if strings.Join(files, "\x00") != strings.Join(next, "\x00") {
		return errors.New("inventory changed during capture")
	}
	return t.Close()
}
