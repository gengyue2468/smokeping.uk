package syncer

import (
	"encoding/json"
	"errors"
	"io"
	"os"
	"path/filepath"
	"strings"
	"syscall"
)

const maxChecksumsFile = 32 << 20

type fileMeta struct {
	SHA256 string `json:"sha256"`
	Size   int64  `json:"size"`
	Mtime  int64  `json:"mtime,omitempty"`
}

type checksumDoc struct {
	Version int                 `json:"version"`
	Files   map[string]fileMeta `json:"files"`
}

func validRel(rel string) bool {
	if rel == "" || filepath.IsAbs(rel) || strings.ContainsRune(rel, 0) {
		return false
	}
	for rel != "" {
		part := rel
		if i := strings.IndexByte(rel, '/'); i >= 0 {
			part, rel = rel[:i], rel[i+1:]
		} else {
			rel = ""
		}
		if part == "" || part == "." || part == ".." || len(part) > 255 {
			return false
		}
	}
	return true
}

func validMetaName(name string) bool {
	if !strings.HasPrefix(name, "data/") && !strings.HasPrefix(name, "config/") {
		return false
	}
	return validRel(strings.TrimPrefix(strings.TrimPrefix(name, "data/"), "config/"))
}

func readChecksums(gen string) map[string]fileMeta {
	f, err := os.Open(filepath.Join(gen, "checksums.json"))
	if err != nil {
		return nil
	}
	defer f.Close()
	b, err := io.ReadAll(io.LimitReader(f, maxChecksumsFile+1))
	if err != nil || len(b) > maxChecksumsFile {
		return nil
	}
	var doc checksumDoc
	if json.Unmarshal(b, &doc) != nil || doc.Version != 1 || doc.Files == nil || len(doc.Files) > maxEntries+len(configs) {
		return nil
	}
	for name, m := range doc.Files {
		if !validMetaName(name) || !digestRE.MatchString(m.SHA256) || m.Size < 0 || m.Size > maxTotal {
			return nil
		}
	}
	return doc.Files
}

func writeChecksums(stage string, files map[string]fileMeta) error {
	b, err := json.Marshal(checksumDoc{Version: 1, Files: files})
	if err != nil {
		return err
	}
	return writeSync(filepath.Join(stage, "checksums.json"), append(b, '\n'))
}

func writeReused(stage string, names []string) error {
	if len(names) == 0 {
		return nil
	}
	b, err := json.Marshal(struct {
		Version int      `json:"version"`
		Files   []string `json:"files"`
	}{1, names})
	if err != nil {
		return err
	}
	return writeSync(filepath.Join(stage, "reused.json"), append(b, '\n'))
}

func statMeta(f *os.File, digest string) (fileMeta, error) {
	var st syscall.Stat_t
	if err := syscall.Fstat(int(f.Fd()), &st); err != nil {
		return fileMeta{}, err
	}
	return fileMeta{SHA256: digest, Size: st.Size, Mtime: st.Mtim.Nano()}, nil
}

func pathMeta(path, digest string) (fileMeta, error) {
	st, err := os.Stat(path)
	if err != nil {
		return fileMeta{}, err
	}
	if !st.Mode().IsRegular() {
		return fileMeta{}, errors.New("not a regular file")
	}
	return fileMeta{SHA256: digest, Size: st.Size(), Mtime: st.ModTime().UnixNano()}, nil
}
