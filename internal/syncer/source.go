// Package syncer implements the Linux SmokePing snapshot protocol.
package syncer

import (
	"archive/tar"
	"bytes"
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
	"syscall"
	"time"
	"unicode/utf8"
)

const maxConfig = 4 << 20
const maxRRD = 128 << 20
const maxBaseline = 16 << 20
const maxEntries = 100000
const maxTotal int64 = 100 * 1024 * 1024 * 1024

var configs = []string{"Database", "General", "Slaves", "Targets", "Presentation"}
var nameRE = regexp.MustCompile(`^[A-Za-z0-9_-]+$`)
var rrdRE = regexp.MustCompile(`^[A-Za-z0-9_-]+(~[A-Za-z0-9_-]+)?\.rrd$`)
var sectionRE = regexp.MustCompile(`^\++\s*[A-Za-z0-9_-]+$`)
var archiveRE = regexp.MustCompile(`^(AVERAGE|MIN|MAX)\s+[\d.]+\s+\d+\s+\d+$`)
var presetRE = regexp.MustCompile(`^"[^"\n]+"\s+\d+[hd]$`)
var allowed = map[string]string{
	"Database": " step pings ", "General": " display_name ",
	"Slaves":       " display_name color ",
	"Targets":      " probe slaves nomasterpoll pings step menu title remark host lookup authoritative require_noerror multihost ",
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

func publicConfig(name string, raw []byte) ([]byte, error) {
	if !utf8.Valid(raw) {
		return nil, errors.New("invalid config encoding")
	}
	var out []string
	for _, line := range strings.Split(string(raw), "\n") {
		line = strings.TrimSpace(line)
		if line == "" || strings.HasPrefix(line, "#") || strings.HasPrefix(line, "***") {
			continue
		}
		if strings.HasPrefix(line, "@") || strings.HasSuffix(line, `\`) {
			if name == "General" && line == "@include /config/pathnames" {
				continue
			}
			return nil, errors.New("unsupported config expansion")
		}
		if sectionRE.MatchString(line) {
			out = append(out, line)
			continue
		}
		if i := strings.IndexByte(line, '='); i >= 0 {
			key := strings.TrimSpace(line[:i])
			if strings.Contains(allowed[name], " "+key+" ") {
				out = append(out, line)
			}
			continue
		}
		if name == "Database" && archiveRE.MatchString(line) || name == "Presentation" && presetRE.MatchString(line) {
			out = append(out, line)
			continue
		}
		return nil, errors.New("unsupported config syntax")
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
				if entry.Type().IsRegular() && strings.HasSuffix(name, ".slave_cache") {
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
					f, err := openAt(dir, []string{name})
					if err != nil {
						return err
					}
					f.Close()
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

func lockedCopy(f *os.File, out io.Writer) (string, int64, error) {
	lock := syscall.Flock_t{Type: syscall.F_RDLCK, Whence: 0, Start: 0, Len: 0}
	var err error
	for attempt := 0; attempt < 8; attempt++ {
		err = syscall.FcntlFlock(f.Fd(), syscall.F_SETLK, &lock)
		if err == nil {
			break
		}
		if err != syscall.EAGAIN && err != syscall.EACCES {
			return "", 0, err
		}
		if attempt < 7 {
			time.Sleep(100 * time.Millisecond)
		}
	}
	if err != nil {
		return "", 0, err
	}
	defer func() { lock.Type = syscall.F_UNLCK; _ = syscall.FcntlFlock(f.Fd(), syscall.F_SETLK, &lock) }()
	var before, after syscall.Stat_t
	if err = syscall.Fstat(int(f.Fd()), &before); err != nil {
		return "", 0, err
	}
	if before.Size <= 0 || before.Size > maxRRD {
		return "", 0, errors.New("invalid RRD size")
	}
	h := sha256.New()
	n, err := io.CopyN(io.MultiWriter(out, h), f, before.Size)
	if err != nil {
		return "", 0, err
	}
	if err = syscall.Fstat(int(f.Fd()), &after); err != nil {
		return "", 0, err
	}
	if before.Size != after.Size || before.Mtim != after.Mtim || before.Ctim != after.Ctim {
		return "", 0, errors.New("RRD changed during read")
	}
	return hex.EncodeToString(h.Sum(nil)), n, nil
}

func add(t *tar.Writer, name string, r io.Reader, size int64) error {
	if err := t.WriteHeader(&tar.Header{Name: name, Mode: 0600, Size: size}); err != nil {
		return err
	}
	_, err := io.CopyN(t, r, size)
	return err
}

func produce(configDir, dataDir string, out io.Writer, baseline map[string]string) error {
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
		public[name], err = publicConfig(name, raw[name])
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
		spool, err := os.CreateTemp("", "smokeping-sync-*")
		if err != nil {
			f.Close()
			return err
		}
		// Unlink immediately so the spool cannot outlive this process.
		if err = os.Remove(spool.Name()); err != nil {
			spool.Close()
			f.Close()
			return err
		}
		digest, size, err := lockedCopy(f, spool)
		f.Close()
		if err == nil {
			if baseline[name] == digest {
				err = add(t, "reuse/"+name, strings.NewReader(digest), int64(len(digest)))
			} else if _, err = spool.Seek(0, io.SeekStart); err == nil {
				err = add(t, "data/"+name, spool, size)
			}
		}
		spool.Close()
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
