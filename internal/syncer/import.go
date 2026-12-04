package syncer

import (
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"flag"
	"fmt"
	"io"
	"os"
	"path/filepath"
	"strings"
	"syscall"
	"time"
)

func runImport(args []string, out io.Writer) error {
	f := flag.NewFlagSet("import", flag.ContinueOnError)
	f.SetOutput(io.Discard)
	source := f.String("source", "", "")
	dest := f.String("destination", "", "")
	validator := f.String("validator", "", "")
	timeout := f.Float64("validation-timeout", 300, "")
	immutable := f.Bool("source-is-immutable", false, "")
	if err := f.Parse(args); err != nil {
		return err
	}
	if f.NArg() != 0 || *source == "" || *dest == "" || !*immutable {
		return errors.New("import requires source, destination and --source-is-immutable")
	}
	duration, err := seconds(*timeout)
	if err != nil {
		return err
	}
	result, err := importSnapshot(*source, *dest, *validator, duration)
	if err == nil {
		_, err = fmt.Fprintln(out, result)
	}
	return err
}

type importQuota struct {
	total    int64
	count    int
	maxBytes int64
	maxFiles int
}

func (q *importQuota) add(size, fileLimit int64) error {
	if size < 0 || size > fileLimit {
		return errors.New("import file too large")
	}
	if q.count >= q.maxFiles || size > q.maxBytes-q.total {
		return errors.New("import limit exceeded")
	}
	q.count++
	q.total += size
	return nil
}

// Read at most one byte past the initially observed size on each pass. This
// prevents concurrent growth from bypassing the budget or extending a copy.
func hashSized(f *os.File, out io.Writer, size int64) (string, error) {
	if out == nil {
		out = io.Discard
	}
	h := sha256.New()
	n, err := io.Copy(io.MultiWriter(out, h), io.LimitReader(f, size))
	if err != nil {
		return "", err
	}
	if n != size {
		return "", errors.New("source size changed during copy")
	}
	var extra [1]byte
	extraN, err := f.Read(extra[:])
	if extraN != 0 {
		return "", errors.New("source size changed during copy")
	}
	if err != nil && err != io.EOF {
		return "", err
	}
	return hex.EncodeToString(h.Sum(nil)), nil
}

func copyStable(root *os.File, name, target string, limit int64, quota *importQuota) error {
	f, err := openAt(root, strings.Split(name, "/"))
	if err != nil {
		return err
	}
	defer f.Close()
	var before, after syscall.Stat_t
	if err = syscall.Fstat(int(f.Fd()), &before); err != nil {
		return err
	}
	if err = quota.add(before.Size, limit); err != nil {
		return err
	}
	if err = os.MkdirAll(filepath.Dir(target), 0700); err != nil {
		return err
	}
	out, err := os.OpenFile(target, os.O_CREATE|os.O_EXCL|os.O_WRONLY, 0600)
	if err != nil {
		return err
	}
	hash, err := hashSized(f, out, before.Size)
	if err == nil {
		err = out.Sync()
	}
	closeErr := out.Close()
	if err != nil {
		return err
	}
	if closeErr != nil {
		return closeErr
	}
	if _, err = f.Seek(0, io.SeekStart); err != nil {
		return err
	}
	second, err := hashSized(f, nil, before.Size)
	if err != nil {
		return err
	}
	if err = syscall.Fstat(int(f.Fd()), &after); err != nil {
		return err
	}
	if hash != second || before.Size != after.Size || before.Mtim != after.Mtim || before.Ctim != after.Ctim {
		return errors.New("source changed during copy")
	}
	return nil
}

// Reuse only independently hashed regular files in the private, immutable
// preceding generation. Both the temporary copy and linked inode are checked.
func reuseGeneration(stage, previous string) error {
	if previous == "" {
		return nil
	}
	base := filepath.Dir(previous)
	for _, kind := range []string{"config", "data"} {
		root, err := openDir(filepath.Join(stage, kind))
		if err != nil {
			return err
		}
		var names []string
		if kind == "config" {
			names = configs
		} else {
			names, err = scan(root)
		}
		if err != nil {
			root.Close()
			return err
		}
		oldRoot, err := openDir(filepath.Join(base, kind))
		if err != nil {
			root.Close()
			return err
		}
		for _, name := range names {
			parts := strings.Split(name, "/")
			fresh, e := openAt(root, parts)
			if e != nil {
				oldRoot.Close()
				root.Close()
				return e
			}
			newHash, e := hashFile(fresh, nil)
			fresh.Close()
			if e != nil {
				oldRoot.Close()
				root.Close()
				return e
			}
			old, e := openAt(oldRoot, parts)
			if os.IsNotExist(e) {
				continue
			}
			if e != nil {
				oldRoot.Close()
				root.Close()
				return e
			}
			oldHash, e := hashFile(old, nil)
			oldStat, statErr := old.Stat()
			old.Close()
			if e != nil {
				oldRoot.Close()
				root.Close()
				return e
			}
			if statErr != nil {
				oldRoot.Close()
				root.Close()
				return statErr
			}
			if oldHash != newHash {
				continue
			}
			dst := filepath.Join(stage, kind, name)
			src := filepath.Join(base, kind, name)
			if e = os.Remove(dst); e == nil {
				e = os.Link(src, dst)
			}
			if e != nil {
				oldRoot.Close()
				root.Close()
				return e
			}
			linked, e := openAt(root, parts)
			if e != nil {
				oldRoot.Close()
				root.Close()
				return e
			}
			linkedStat, e := linked.Stat()
			if e == nil && !os.SameFile(oldStat, linkedStat) {
				e = errors.New("previous inode changed")
			}
			var check string
			if e == nil {
				check, e = hashFile(linked, nil)
			}
			linked.Close()
			if e == nil && check != newHash {
				e = errors.New("previous file changed")
			}
			if e != nil {
				oldRoot.Close()
				root.Close()
				return e
			}
		}
		oldRoot.Close()
		root.Close()
	}
	return nil
}

func importSnapshot(source, dest, validator string, timeout time.Duration) (string, error) {
	st, err := os.Stat(validator)
	if err != nil || !st.Mode().IsRegular() || st.Mode()&0111 == 0 {
		return "", errors.New("executable reader validator is required")
	}
	source, err = filepath.Abs(source)
	if err != nil {
		return "", err
	}
	dest, err = filepath.Abs(dest)
	if err != nil {
		return "", err
	}
	if source == dest || strings.HasPrefix(source, dest+string(os.PathSeparator)) || strings.HasPrefix(dest, source+string(os.PathSeparator)) {
		return "", errors.New("source and destination overlap")
	}
	s, err := openDir(source)
	if err != nil {
		return "", err
	}
	defer s.Close()
	config, err := openDir(filepath.Join(source, "config"))
	if err != nil {
		return "", err
	}
	defer config.Close()
	data, err := openDir(filepath.Join(source, "data"))
	if err != nil {
		return "", err
	}
	defer data.Close()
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
	previous, _, err := previousFiles(dest)
	if err != nil {
		return "", err
	}
	gens := filepath.Join(dest, "generations")
	if err = os.MkdirAll(gens, 0700); err != nil {
		return "", err
	}
	g, err := openDir(gens)
	if err != nil {
		return "", err
	}
	g.Close()
	readers, err := regularLock(filepath.Join(dest, ".reader-readers.lock"), syscall.O_RDONLY|syscall.O_CREAT, 0640)
	if err != nil {
		return "", err
	}
	err = readers.Sync()
	readers.Close()
	if err != nil {
		return "", err
	}
	if err = syncDir(dest); err != nil {
		return "", err
	}
	stage, err := os.MkdirTemp(gens, ".staging-")
	if err != nil {
		return "", err
	}
	defer os.RemoveAll(stage)
	files, err := scanLimit(data, maxEntries-len(configs))
	if err != nil {
		return "", err
	}
	if len(files) == 0 {
		return "", errors.New("no RRD files")
	}
	quota := &importQuota{maxBytes: maxTotal, maxFiles: maxEntries}
	for _, name := range configs {
		if err = copyStable(config, name, filepath.Join(stage, "config", name), maxConfig, quota); err != nil {
			return "", err
		}
	}
	for _, name := range files {
		if err = copyStable(data, name, filepath.Join(stage, "data", name), maxRRD, quota); err != nil {
			return "", err
		}
	}
	again, err := scanLimit(data, maxEntries-len(configs))
	if err != nil {
		return "", err
	}
	if strings.Join(files, "\x00") != strings.Join(again, "\x00") {
		return "", errors.New("source inventory changed")
	}
	if err = reuseGeneration(stage, previous); err != nil {
		return "", err
	}
	return publish(stage, dest, validator, timeout)
}
