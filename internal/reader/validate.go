package reader

import (
	"encoding/json"
	"fmt"
	"io"
	"os"
	"path/filepath"
	"regexp"
	"sort"
	"strings"
)

const maxChecksums = 32 << 20
const maxMetadataEntries = 100000
const maxMetadataBytes int64 = 1 << 40

var digestRE = regexp.MustCompile(`^[0-9a-f]{64}$`)

type checksumEntry struct {
	SHA256 string `json:"sha256"`
	Size   int64  `json:"size"`
	Mtime  int64  `json:"mtime,omitempty"`
}

type checksumFile struct {
	Version int                      `json:"version"`
	Files   map[string]checksumEntry `json:"files"`
}

func validRel(rel string) bool {
	if rel == "" || filepath.IsAbs(rel) {
		return false
	}
	for rel != "" {
		part := rel
		if i := strings.IndexByte(rel, '/'); i >= 0 {
			part, rel = rel[:i], rel[i+1:]
		} else {
			rel = ""
		}
		if part == "" || part == "." || part == ".." {
			return false
		}
	}
	return true
}

func loadChecksums(root string) map[string]checksumEntry {
	p := filepath.Join(root, "checksums.json")
	f, err := os.Open(p)
	if err != nil {
		return nil
	}
	defer f.Close()
	b, err := io.ReadAll(io.LimitReader(f, maxChecksums+1))
	if err != nil || len(b) > maxChecksums {
		return nil
	}
	var c checksumFile
	if json.Unmarshal(b, &c) != nil || c.Version != 1 || c.Files == nil || len(c.Files) > maxMetadataEntries {
		return nil
	}
	result := make(map[string]checksumEntry, len(c.Files))
	for name, e := range c.Files {
		if !validRel(name) || !digestRE.MatchString(e.SHA256) || e.Size < 0 || e.Size > maxMetadataBytes {
			return nil
		}
		result[name] = e
	}
	return result
}

func loadReused(root string) map[string]bool {
	p := filepath.Join(root, "reused.json")
	f, err := os.Open(p)
	if err != nil {
		return nil
	}
	defer f.Close()
	b, err := io.ReadAll(io.LimitReader(f, 1<<20))
	if err != nil {
		return nil
	}
	var doc struct {
		Version int      `json:"version"`
		Files   []string `json:"files"`
	}
	if json.Unmarshal(b, &doc) != nil || doc.Version != 1 || len(doc.Files) > maxMetadataEntries {
		return nil
	}
	result := make(map[string]bool, len(doc.Files))
	for _, name := range doc.Files {
		if !validRel(name) {
			return nil
		}
		if result[name] {
			return nil
		}
		result[name] = true
	}
	return result
}

// validateSnapshot checks parser compatibility and asks librrd to read every
// captured file. Files hard-linked from the previous, already validated
// generation are checked against the generation checksum metadata and skipped.
func validateSnapshot(root string) error {
	m, err := parseConfig(filepath.Join(root, "config"))
	if err != nil {
		return fmt.Errorf("invalid snapshot configuration: %w", err)
	}
	expected := map[string]*Node{}
	for i := range m.Targets {
		n := &m.Targets[i]
		if n.Host == nil {
			continue
		}
		for _, s := range n.Sources {
			parts := strings.Split(n.ID, ".")
			suffix := ""
			if s != "master" {
				suffix = "~" + s
			}
			parts[len(parts)-1] += suffix + ".rrd"
			expected[filepath.Join(parts...)] = n
		}
	}
	checksums := loadChecksums(root)
	reused := loadReused(root)
	seenReused := map[string]bool{}
	data := filepath.Join(root, "data")
	found := map[string]bool{}
	count := 0
	err = filepath.WalkDir(data, func(path string, d os.DirEntry, err error) error {
		if err != nil {
			return err
		}
		if path == data {
			return nil
		}
		if d.Type()&os.ModeSymlink != 0 {
			return fmt.Errorf("symlink in data")
		}
		if d.IsDir() {
			return nil
		}
		if path == filepath.Join(data, "sync-manifest.json") {
			return nil
		}
		if !d.Type().IsRegular() || !strings.HasSuffix(d.Name(), ".rrd") {
			return fmt.Errorf("unexpected data file")
		}
		rel, err := filepath.Rel(data, path)
		if err != nil {
			return err
		}
		key := filepath.ToSlash(rel)
		if reused[key] {
			seenReused[key] = true
			info, statErr := d.Info()
			meta, ok := checksums["data/"+key]
			mtimeOK := meta.Mtime == 0 || (statErr == nil && info.ModTime().UnixNano() == meta.Mtime)
			if statErr == nil && ok && info.Size() == meta.Size && mtimeOK {
				found[rel] = true
				count++
				return nil
			}
		}
		stamp, _, err := (nativeRRD{}).Last(path)
		if err != nil {
			return fmt.Errorf("invalid RRD %q: %w", path, err)
		}
		// Exercise archive access too; this does not verify every historic row.
		node := expected[rel]
		step := m.Step
		if node != nil && node.Step > 0 {
			step = node.Step
		}
		for _, a := range m.Archives {
			res := a.Steps * step
			if res <= 0 {
				return fmt.Errorf("invalid archive resolution")
			}
			if _, _, _, _, err = (nativeRRD{}).Fetch(path, a.CF, stamp-res, stamp, res); err != nil {
				return fmt.Errorf("unreadable RRD archive %q: %w", path, err)
			}
		}
		found[rel] = true
		count++
		return nil
	})
	if err != nil {
		return err
	}
	if count == 0 {
		return fmt.Errorf("no RRD files")
	}
	for name := range reused {
		if !seenReused[name] {
			return fmt.Errorf("reused RRD %q is missing", name)
		}
	}
	missing := []string{}
	for rel := range expected {
		if !found[rel] {
			missing = append(missing, rel)
		}
	}
	sort.Strings(missing)
	return json.NewEncoder(os.Stdout).Encode(map[string]any{"version": 1, "rrdFiles": count, "missing": missing})
}
