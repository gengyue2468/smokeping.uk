package reader

import (
	"encoding/json"
	"os"
	"path/filepath"
	"testing"
)

const fakeDigest = "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"

// snapshotWithReused builds a minimal published generation whose data file is
// not a real RRD. Reused metadata must let validation skip librrd entirely.
func snapshotWithReused(t *testing.T) (string, string) {
	t.Helper()
	_, root := fixture(t)
	p := filepath.Join(root, "data", "Group", "Site.rrd")
	if err := os.WriteFile(p, []byte("not an rrd"), 0600); err != nil {
		t.Fatal(err)
	}
	info, err := os.Stat(p)
	if err != nil {
		t.Fatal(err)
	}
	checksums := map[string]any{
		"version": 1,
		"files": map[string]any{
			"data/Group/Site.rrd": map[string]any{
				"sha256": fakeDigest,
				"size":   info.Size(),
				"mtime":  info.ModTime().UnixNano(),
			},
		},
	}
	b, err := json.Marshal(checksums)
	if err != nil {
		t.Fatal(err)
	}
	if err = os.WriteFile(filepath.Join(root, "checksums.json"), b, 0600); err != nil {
		t.Fatal(err)
	}
	reused, err := json.Marshal(map[string]any{"version": 1, "files": []string{"Group/Site.rrd"}})
	if err != nil {
		t.Fatal(err)
	}
	if err = os.WriteFile(filepath.Join(root, "reused.json"), reused, 0600); err != nil {
		t.Fatal(err)
	}
	return root, p
}

func TestValidateSnapshotSkipsMatchingReusedFiles(t *testing.T) {
	root, _ := snapshotWithReused(t)
	if err := validateSnapshot(root); err != nil {
		t.Fatalf("reused file was revalidated: %v", err)
	}
}

func TestValidateSnapshotRechecksReusedFileAfterMtimeChange(t *testing.T) {
	root, p := snapshotWithReused(t)
	info, err := os.Stat(p)
	if err != nil {
		t.Fatal(err)
	}
	stamp := info.ModTime().Add(1)
	if err = os.Chtimes(p, stamp, stamp); err != nil {
		t.Fatal(err)
	}
	if err = validateSnapshot(root); err == nil {
		t.Fatal("accepted reused file whose mtime changed")
	}
}
