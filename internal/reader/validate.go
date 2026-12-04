package reader

import (
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"strings"
)

// validateSnapshot checks parser compatibility and asks librrd to read every
// captured file. Missing expected series are explicitly reported, not fatal.
func validateSnapshot(root string) error {
	m, err := parseConfig(filepath.Join(root, "config"))
	if err != nil {
		return fmt.Errorf("invalid snapshot configuration: %w", err)
	}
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
		stamp, _, err := (nativeRRD{}).Last(path)
		if err != nil {
			return fmt.Errorf("invalid RRD %q: %w", path, err)
		}
		// Exercise archive access too; this does not verify every historic row.
		for _, a := range m.Archives {
			if _, _, _, _, err = (nativeRRD{}).Fetch(path, a.CF, stamp-a.Resolution, stamp, a.Resolution); err != nil {
				return fmt.Errorf("unreadable RRD archive %q: %w", path, err)
			}
		}
		rel, err := filepath.Rel(data, path)
		if err != nil {
			return err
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
	missing := []string{}
	for _, n := range m.Targets {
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
			rel := filepath.Join(parts...)
			if !found[rel] {
				missing = append(missing, rel)
			}
		}
	}
	return json.NewEncoder(os.Stdout).Encode(map[string]any{"version": 1, "rrdFiles": count, "missing": missing})
}
