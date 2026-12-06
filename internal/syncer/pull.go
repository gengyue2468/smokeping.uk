package syncer

import (
	"archive/tar"
	"bufio"
	"bytes"
	"compress/gzip"
	"context"
	"crypto/rand"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"flag"
	"fmt"
	"io"
	"log"
	"math"
	"os"
	"os/exec"
	"path/filepath"
	"regexp"
	"sort"
	"strings"
	"syscall"
	"time"
	"unicode"
)

var currentRE = regexp.MustCompile(`^generations/[0-9a-f]{32}$`)
var digestRE = regexp.MustCompile(`^[0-9a-f]{64}$`)
var sensitiveRE = regexp.MustCompile(`(?im)^\s*[^#\s=]*(password|passwd|secret|token|credential|private[_-]?key|api[_-]?key)[^\s=]*\s*=`)

type pullOptions struct {
	host, config, data, destination, validator, remote string
	attempts                                           int
	timeout, validationTimeout                         time.Duration
	accept, noDelta                                    bool
}

func seconds(n float64) (time.Duration, error) {
	if math.IsNaN(n) || math.IsInf(n, 0) || n <= 0 || n > 86400 {
		return 0, errors.New("invalid timeout")
	}
	return time.Duration(n * float64(time.Second)), nil
}

func runPull(args []string, out io.Writer) error {
	f := flag.NewFlagSet("pull", flag.ContinueOnError)
	f.SetOutput(io.Discard)
	var o pullOptions
	f.StringVar(&o.host, "host", "", "")
	f.StringVar(&o.config, "config-dir", "", "")
	f.StringVar(&o.data, "data-dir", "", "")
	f.StringVar(&o.destination, "destination", "", "")
	f.StringVar(&o.validator, "validator", "", "")
	f.StringVar(&o.remote, "remote-helper", "", "")
	f.IntVar(&o.attempts, "attempts", 3, "")
	timeout := f.Float64("timeout", 300, "")
	validation := f.Float64("validation-timeout", 300, "")
	f.BoolVar(&o.accept, "accept-writer-lock-conflicts", false, "")
	f.BoolVar(&o.noDelta, "no-delta", false, "")
	if err := f.Parse(args); err != nil {
		return err
	}
	if f.NArg() != 0 {
		return errors.New("unexpected arguments")
	}
	var err error
	if o.timeout, err = seconds(*timeout); err != nil {
		return err
	}
	if o.validationTimeout, err = seconds(*validation); err != nil {
		return err
	}
	result, err := pull(o, nil)
	if err == nil {
		_, err = fmt.Fprintln(out, result)
	}
	return err
}

func quote(s string) string { return "'" + strings.ReplaceAll(s, "'", `'\''`) + "'" }

func sshCommand(o pullOptions) ([]string, error) {
	if o.host == "" || strings.HasPrefix(o.host, "-") || strings.IndexFunc(o.host, unicode.IsSpace) >= 0 || strings.ContainsRune(o.host, 0) {
		return nil, errors.New("invalid SSH host")
	}
	if o.remote == "" || o.config == "" || o.data == "" || strings.ContainsRune(o.remote, 0) || strings.ContainsRune(o.config, 0) || strings.ContainsRune(o.data, 0) {
		return nil, errors.New("remote helper and paths are required")
	}
	remote := quote(o.remote) + " source --config-dir " + quote(o.config) + " --data-dir " + quote(o.data)
	return []string{"ssh", "-o", "BatchMode=yes", "-o", "ConnectTimeout=10", "--", o.host, remote}, nil
}

func regularLock(path string, flags int, mode uint32) (*os.File, error) {
	fd, err := syscall.Open(path, flags|syscall.O_NOFOLLOW|syscall.O_CLOEXEC|syscall.O_NONBLOCK, mode)
	if err != nil {
		return nil, err
	}
	f := os.NewFile(uintptr(fd), path)
	st, err := f.Stat()
	if err != nil {
		f.Close()
		return nil, err
	}
	if !st.Mode().IsRegular() {
		f.Close()
		return nil, errors.New("lock is not regular")
	}
	return f, nil
}

func hashFile(f *os.File, out io.Writer) (string, error) {
	h := sha256.New()
	if out == nil {
		out = io.Discard
	}
	_, err := io.Copy(io.MultiWriter(h, out), f)
	if err != nil {
		return "", err
	}
	return hex.EncodeToString(h.Sum(nil)), nil
}

func validDataRel(rel string) bool {
	parts := strings.Split(filepath.ToSlash(rel), "/")
	if len(parts) == 0 || !rrdRE.MatchString(parts[len(parts)-1]) {
		return false
	}
	for _, p := range parts[:len(parts)-1] {
		if !nameRE.MatchString(p) {
			return false
		}
	}
	return true
}

// previousFiles returns the previous data root, the digest baseline for the
// source, and the generation's checksum metadata. When checksums.json is
// present it is trusted instead of re-hashing every file; otherwise the old
// full scan is used as a safe fallback.
func previousFiles(dest string) (string, map[string]string, map[string]fileMeta, error) {
	result := map[string]string{}
	current := filepath.Join(dest, "current")
	st, err := os.Lstat(current)
	if os.IsNotExist(err) {
		return "", result, map[string]fileMeta{}, nil
	}
	if err != nil {
		return "", nil, nil, err
	}
	if st.Mode()&os.ModeSymlink == 0 {
		return "", nil, nil, errors.New("invalid current")
	}
	link, err := os.Readlink(current)
	if err != nil {
		return "", nil, nil, err
	}
	if !currentRE.MatchString(link) {
		return "", nil, nil, errors.New("invalid current link")
	}
	gen := filepath.Join(dest, filepath.FromSlash(link))
	root := filepath.Join(gen, "data")
	if meta := readChecksums(gen); meta != nil {
		for name, m := range meta {
			if !strings.HasPrefix(name, "data/") {
				continue
			}
			rel := strings.TrimPrefix(name, "data/")
			if !validDataRel(rel) {
				return "", nil, nil, errors.New("invalid checksum entry")
			}
			result[rel] = m.SHA256
		}
		return root, result, meta, nil
	}
	d, err := openDir(root)
	if err != nil {
		return "", nil, nil, err
	}
	defer d.Close()
	meta := map[string]fileMeta{}
	// Published data includes one metadata file; walk using a temporary FD-safe variant.
	var walk func(*os.File, string) error
	walk = func(dir *os.File, prefix string) error {
		fd, e := syscall.Openat(int(dir.Fd()), ".", syscall.O_RDONLY|syscall.O_DIRECTORY|syscall.O_CLOEXEC, 0)
		if e != nil {
			return e
		}
		tmp := os.NewFile(uintptr(fd), "dir")
		entries, e := tmp.ReadDir(-1)
		tmp.Close()
		if e != nil {
			return e
		}
		for _, entry := range entries {
			name := entry.Name()
			if prefix == "" && name == "sync-manifest.json" {
				continue
			}
			p := prefix + name
			if entry.IsDir() && nameRE.MatchString(name) {
				fd, e := syscall.Openat(int(dir.Fd()), name, syscall.O_RDONLY|syscall.O_DIRECTORY|syscall.O_NOFOLLOW|syscall.O_CLOEXEC, 0)
				if e != nil {
					return e
				}
				child := os.NewFile(uintptr(fd), "dir")
				e = walk(child, p+"/")
				child.Close()
				if e != nil {
					return e
				}
			} else if entry.Type().IsRegular() && rrdRE.MatchString(name) {
				f, e := openAt(dir, []string{name})
				if e != nil {
					return e
				}
				hash, e := hashFile(f, nil)
				m, me := statMeta(f, hash)
				f.Close()
				if e != nil {
					return e
				}
				if me != nil {
					return me
				}
				result[p] = hash
				meta["data/"+p] = m
			} else {
				return errors.New("invalid previous data entry")
			}
		}
		return nil
	}
	if err = walk(d, ""); err != nil {
		return "", nil, nil, err
	}
	return root, result, meta, nil
}

func receive(stream io.Reader, stage, previous string, baseline map[string]string, prevMeta map[string]fileMeta) error {
	return receiveStats(stream, stage, previous, baseline, prevMeta, &transferStats{})
}

func receiveStats(stream io.Reader, stage, previous string, baseline map[string]string, prevMeta map[string]fileMeta, stats *transferStats) error {
	r := tar.NewReader(stream)
	seen := map[string]bool{}
	series := map[string]bool{}
	meta := map[string]fileMeta{}
	var reused []string
	var prevRoot *os.File
	if previous != "" {
		var err error
		prevRoot, err = openDir(previous)
		if err != nil {
			return err
		}
		defer prevRoot.Close()
		if prevMeta == nil {
			prevMeta = readChecksums(filepath.Dir(previous))
		}
	}
	var total int64
	for {
		h, err := r.Next()
		if err == io.EOF {
			break
		}
		if err != nil {
			return err
		}
		if (h.Typeflag != tar.TypeReg && h.Typeflag != tar.TypeRegA) || seen[h.Name] {
			return errors.New("invalid archive member")
		}
		seen[h.Name] = true
		parts := strings.Split(h.Name, "/")
		var limit int64
		reuse := false
		kind := ""
		if len(parts) == 2 && parts[0] == "config" && containsConfig(parts[1]) {
			limit = maxConfig
			kind = "config"
		} else if len(parts) >= 2 && (parts[0] == "data" || parts[0] == "reuse" || parts[0] == "delta") && rrdRE.MatchString(parts[len(parts)-1]) {
			for _, p := range parts[1 : len(parts)-1] {
				if !nameRE.MatchString(p) {
					return errors.New("invalid archive path")
				}
			}
			name := strings.Join(parts[1:], "/")
			if series[name] {
				return errors.New("duplicate RRD")
			}
			series[name] = true
			reuse = parts[0] == "reuse"
			kind = "data"
			limit = maxRRD
			if reuse {
				limit = 64
			}
		} else {
			return errors.New("invalid archive path")
		}
		if h.Size < 0 || h.Size > limit {
			return errors.New("archive member too large")
		}
		total += h.Size
		if total > maxTotal || len(seen) > maxEntries {
			return errors.New("archive limit exceeded")
		}
		name := strings.Join(parts[1:], "/")
		path := filepath.Join(stage, kind, filepath.FromSlash(name))
		if err = os.MkdirAll(filepath.Dir(path), 0700); err != nil {
			return err
		}
		if reuse {
			token, e := io.ReadAll(r)
			if e != nil {
				return e
			}
			if previous == "" || prevRoot == nil || !digestRE.Match(token) || baseline[name] != string(token) {
				return errors.New("invalid reuse reference")
			}
			old, e := openAt(prevRoot, parts[1:])
			if e != nil {
				return e
			}
			oldInfo, e := old.Stat()
			if e != nil {
				old.Close()
				return e
			}
			if !oldInfo.Mode().IsRegular() {
				old.Close()
				return errors.New("invalid reuse source")
			}
			m, trusted := prevMeta["data/"+name]
			if trusted && (m.SHA256 != string(token) || m.Size != oldInfo.Size() || m.Mtime != oldInfo.ModTime().UnixNano()) {
				trusted = false
			}
			if !trusted {
				hash, e := hashFile(old, nil)
				if e != nil {
					old.Close()
					return e
				}
				if hash != string(token) {
					old.Close()
					return errors.New("previous file changed")
				}
				m = fileMeta{SHA256: hash, Size: oldInfo.Size(), Mtime: oldInfo.ModTime().UnixNano()}
			}
			old.Close()
			if e = os.Link(filepath.Join(previous, filepath.FromSlash(name)), path); e != nil {
				return e
			}
			linked, e := os.Lstat(path)
			if e != nil || !os.SameFile(oldInfo, linked) {
				return errors.New("previous inode changed")
			}
			meta["data/"+name] = m
			stats.rrdBytes += oldInfo.Size()
			stats.reusedBytes += oldInfo.Size()
			stats.reusedFiles++
			reused = append(reused, name)
			continue
		}
		dest, err := os.OpenFile(path, os.O_CREATE|os.O_EXCL|os.O_WRONLY, 0600)
		if err != nil {
			return err
		}
		hsh := sha256.New()
		digest := ""
		if parts[0] == "delta" {
			if prevRoot == nil {
				dest.Close()
				return errors.New("delta without previous generation")
			}
			old, e := openAt(prevRoot, parts[1:])
			if e != nil {
				dest.Close()
				return e
			}
			var size int64
			digest, size, err = receiveDelta(r, old, dest, baseline[name], h.Size, stats)
			old.Close()
			if size > h.Size {
				total += size - h.Size
			}
			if total > maxTotal {
				err = errors.New("archive limit exceeded")
			}
		} else {
			_, err = copySized(io.MultiWriter(dest, hsh), r, h.Size)
			digest = hex.EncodeToString(hsh.Sum(nil))
		}
		if err == nil {
			err = dest.Sync()
		}
		closeErr := dest.Close()
		if err != nil {
			return err
		}
		if closeErr != nil {
			return closeErr
		}
		m, err := pathMeta(path, digest)
		if err != nil {
			return err
		}
		meta[kind+"/"+name] = m
		if kind == "data" {
			stats.rrdBytes += m.Size
			if parts[0] == "delta" {
				stats.deltaFiles++
			} else {
				stats.fullFiles++
			}
		}
	}
	for _, name := range configs {
		if !seen["config/"+name] {
			return errors.New("incomplete archive")
		}
	}
	if len(series) == 0 {
		return errors.New("incomplete archive")
	}
	if err := writeChecksums(stage, meta); err != nil {
		return err
	}
	sort.Strings(reused)
	return writeReused(stage, reused)
}

func containsConfig(s string) bool {
	for _, n := range configs {
		if n == s {
			return true
		}
	}
	return false
}

func process(ctx context.Context, args []string) *exec.Cmd {
	cmd := exec.CommandContext(ctx, args[0], args[1:]...)
	cmd.SysProcAttr = &syscall.SysProcAttr{Setpgid: true}
	cmd.Cancel = func() error {
		if cmd.Process == nil {
			return os.ErrProcessDone
		}
		err := syscall.Kill(-cmd.Process.Pid, syscall.SIGKILL)
		if err == syscall.ESRCH {
			return os.ErrProcessDone
		}
		return err
	}
	cmd.WaitDelay = time.Second
	return cmd
}

func capture(args []string, stage, previous string, baseline map[string]string, prevMeta map[string]fileMeta, timeout time.Duration) error {
	return captureStats(args, stage, previous, baseline, prevMeta, timeout, &transferStats{})
}

func captureStats(args []string, stage, previous string, baseline map[string]string, prevMeta map[string]fileMeta, timeout time.Duration, stats *transferStats, noDelta ...bool) (resultErr error) {
	request := make(map[string]string, len(baseline)+1)
	if len(noDelta) == 0 || !noDelta[0] {
		request = deltaSignatures(previous, baseline)
	} else {
		for name, digest := range baseline {
			request[name] = digest
		}
	}
	request[compressionKey] = "gzip-v1"
	payload, err := json.Marshal(request)
	if err != nil {
		return err
	}
	if len(payload) > maxBaseline {
		payload, err = json.Marshal(baseline)
		if err != nil {
			return err
		}
		if len(payload) > maxBaseline {
			return errors.New("baseline too large")
		}
	}
	ctx, cancel := context.WithTimeout(context.Background(), timeout)
	defer cancel()
	cmd := process(ctx, args)
	input := &countReader{r: bytes.NewReader(payload)}
	cmd.Stdin = input
	defer func() { stats.baselineBytes = input.n }()
	stdout, err := cmd.StdoutPipe()
	if err != nil {
		return err
	}
	if err = cmd.Start(); err != nil {
		return err
	}
	encoded := &countReader{r: stdout}
	buffered := bufio.NewReader(encoded)
	var stream io.Reader = buffered
	magic, peekErr := buffered.Peek(2)
	var zipped *gzip.Reader
	if peekErr == nil && magic[0] == 0x1f && magic[1] == 0x8b {
		zipped, err = gzip.NewReader(buffered)
		if err == nil {
			stream = zipped
			stats.compressed = true
		}
	} else if peekErr != nil {
		err = peekErr
	}
	plain := &countReader{r: stream}
	if err == nil {
		err = receiveStats(plain, stage, previous, baseline, prevMeta, stats)
	}
	if err == nil {
		var n int64
		n, err = io.CopyN(io.Discard, plain, 1<<20+1)
		if err == io.EOF {
			err = nil
		} else if err == nil && n > 1<<20 {
			err = errors.New("excess archive trailer")
		}
	}
	if zipped != nil {
		if closeErr := zipped.Close(); err == nil {
			err = closeErr
		}
	}
	stats.applicationBytes = encoded.n
	stats.tarBytes = plain.n
	if err != nil {
		_ = cmd.Cancel()
	}
	waitErr := cmd.Wait()
	if ctx.Err() != nil {
		return errors.New("capture exceeded timeout")
	}
	if err != nil {
		return err
	}
	if waitErr != nil {
		return errors.New("source command failed")
	}
	return nil
}

type validationReport struct {
	Version  int      `json:"version"`
	RRDFiles int      `json:"rrdFiles"`
	Missing  []string `json:"missing"`
}

func validate(stage, validator string, timeout time.Duration) ([]byte, error) {
	ctx, cancel := context.WithTimeout(context.Background(), timeout)
	defer cancel()
	cmd := process(ctx, []string{validator, "-validate-snapshot", stage})
	// Limit output as it is produced, not only after collecting it.
	var out boundedBuffer
	out.limit = 1024 * 1024
	cmd.Stdout = &out
	if err := cmd.Run(); err != nil {
		if ctx.Err() != nil {
			return nil, errors.New("validator timeout")
		}
		return nil, errors.New("validator failed")
	}
	if out.overflow {
		return nil, errors.New("validator response too large")
	}
	var report validationReport
	if err := json.Unmarshal(out.Bytes(), &report); err != nil || report.Version != 1 || report.RRDFiles < 1 || report.Missing == nil {
		return nil, errors.New("invalid validator response")
	}
	var raw struct {
		Missing []json.RawMessage `json:"missing"`
	}
	if err := json.Unmarshal(out.Bytes(), &raw); err != nil {
		return nil, errors.New("invalid validator response")
	}
	for _, item := range raw.Missing {
		if len(item) == 0 || item[0] != '"' {
			return nil, errors.New("invalid validator response")
		}
	}
	return json.Marshal(report)
}

type boundedBuffer struct {
	bytes.Buffer
	limit    int
	overflow bool
}

func (b *boundedBuffer) Write(p []byte) (int, error) {
	n := len(p)
	remaining := b.limit - b.Len()
	if remaining < 0 {
		remaining = 0
	}
	if len(p) > remaining {
		b.overflow = true
		p = p[:remaining]
	}
	_, _ = b.Buffer.Write(p)
	return n, nil
}

func syncDir(path string) error {
	f, err := openDir(path)
	if err != nil {
		return err
	}
	defer f.Close()
	return f.Sync()
}
func writeSync(path string, b []byte) error {
	f, err := os.OpenFile(path, os.O_WRONLY|os.O_CREATE|os.O_EXCL, 0600)
	if err != nil {
		return err
	}
	_, err = f.Write(b)
	if err == nil {
		err = f.Sync()
	}
	e := f.Close()
	if err != nil {
		return err
	}
	return e
}

func publish(stage, dest, validator string, timeout time.Duration) (string, error) {
	for _, name := range configs {
		b, err := os.ReadFile(filepath.Join(stage, "config", name))
		if err != nil {
			return "", err
		}
		if sensitiveRE.Match(b) {
			return "", errors.New("sensitive-looking configuration directive rejected")
		}
	}
	report, err := validate(stage, validator, timeout)
	if err != nil {
		return "", err
	}
	if err = writeSync(filepath.Join(stage, "validation.json"), append(report, '\n')); err != nil {
		return "", err
	}
	manifest, _ := json.Marshal(map[string]any{"version": 1, "completedAt": time.Now().Unix()})
	if err = writeSync(filepath.Join(stage, "data", "sync-manifest.json"), append(manifest, '\n')); err != nil {
		return "", err
	}
	var dirs []string
	err = filepath.WalkDir(stage, func(path string, d os.DirEntry, e error) error {
		if e != nil {
			return e
		}
		if d.IsDir() {
			dirs = append(dirs, path)
		}
		return nil
	})
	if err != nil {
		return "", err
	}
	for i := len(dirs) - 1; i >= 0; i-- {
		if err = syncDir(dirs[i]); err != nil {
			return "", err
		}
	}
	var id [16]byte
	if _, err = rand.Read(id[:]); err != nil {
		return "", err
	}
	ident := hex.EncodeToString(id[:])
	generations := filepath.Join(dest, "generations")
	final := filepath.Join(generations, ident)
	if err = os.Rename(stage, final); err != nil {
		return "", err
	}
	if err = syncDir(generations); err != nil {
		return "", err
	}
	link := filepath.Join(dest, ".current-"+ident)
	if err = os.Symlink("generations/"+ident, link); err != nil {
		return "", err
	}
	defer os.Remove(link)
	if err = os.Rename(link, filepath.Join(dest, "current")); err != nil {
		return "", err
	}
	if err = syncDir(dest); err != nil {
		return "", err
	}
	return final, nil
}

// commandOverride permits isolated tests to exercise the exact capture protocol.
func pull(o pullOptions, commandOverride []string) (string, error) {
	if !o.accept {
		return "", errors.New("explicit acceptance of writer lock conflicts is required")
	}
	if o.attempts < 1 || o.attempts > 10 || o.timeout <= 0 || o.timeout > 24*time.Hour || o.validationTimeout <= 0 || o.validationTimeout > 24*time.Hour {
		return "", errors.New("invalid limits")
	}
	st, err := os.Stat(o.validator)
	if err != nil || !st.Mode().IsRegular() || st.Mode()&0111 == 0 {
		return "", errors.New("executable reader validator is required")
	}
	cmd := commandOverride
	if cmd == nil {
		cmd, err = sshCommand(o)
		if err != nil {
			return "", err
		}
	}
	if o.destination == "" {
		return "", errors.New("destination required")
	}
	dest, err := filepath.Abs(o.destination)
	if err != nil {
		return "", err
	}
	if err = os.MkdirAll(dest, 0700); err != nil {
		return "", err
	}
	root, err := openDir(dest)
	if err != nil {
		return "", err
	}
	root.Close()
	lock, err := regularLock(filepath.Join(dest, ".lock"), syscall.O_WRONLY|syscall.O_CREAT, 0600)
	if err != nil {
		return "", err
	}
	defer lock.Close()
	if err = syscall.Flock(int(lock.Fd()), syscall.LOCK_EX|syscall.LOCK_NB); err != nil {
		return "", err
	}
	defer syscall.Flock(int(lock.Fd()), syscall.LOCK_UN)
	previous, baseline, prevMeta, err := previousFiles(dest)
	if err != nil {
		return "", err
	}
	gens := filepath.Join(dest, "generations")
	if err = os.MkdirAll(gens, 0700); err != nil {
		return "", err
	}
	d, err := openDir(gens)
	if err != nil {
		return "", err
	}
	d.Close()
	readers, err := regularLock(filepath.Join(dest, ".reader-readers.lock"), syscall.O_RDONLY|syscall.O_CREAT, 0640)
	if err != nil {
		return "", err
	}
	if err = readers.Sync(); err != nil {
		readers.Close()
		return "", err
	}
	readers.Close()
	if err = syncDir(dest); err != nil {
		return "", err
	}
	for attempt := 0; attempt < o.attempts; attempt++ {
		stage, e := os.MkdirTemp(gens, ".staging-")
		if e != nil {
			return "", e
		}
		stats := &transferStats{}
		e = captureStats(cmd, stage, previous, baseline, prevMeta, o.timeout, stats, o.noDelta)
		log.Printf("snapshot transfer attempt=%d capture_success=%t baseline_bytes=%d application_bytes=%d tar_bytes=%d gzip=%t rrd_bytes=%d reused_bytes=%d delta_reused_bytes=%d full_files=%d reused_files=%d delta_files=%d compression_ratio=%.6f delta_hit_ratio=%.6f", attempt+1, e == nil, stats.baselineBytes, stats.applicationBytes, stats.tarBytes, stats.compressed, stats.rrdBytes, stats.reusedBytes, stats.deltaReusedBytes, stats.fullFiles, stats.reusedFiles, stats.deltaFiles, ratio(stats.applicationBytes, stats.tarBytes), ratio(stats.deltaReusedBytes, stats.rrdBytes))
		if e == nil {
			var result string
			result, e = publish(stage, dest, o.validator, o.validationTimeout)
			if e == nil {
				return result, nil
			}
		}
		os.RemoveAll(stage)
		err = e
		if attempt+1 < o.attempts {
			time.Sleep(time.Duration(attempt+1) * 500 * time.Millisecond)
		}
	}
	return "", err
}
