package syncer

import (
	"io"
	"os"
	"path/filepath"
	"testing"
	"time"
)

func TestImportSnapshot(t *testing.T) {
	c, d := fixture(t)
	root := filepath.Dir(c)
	if err := os.WriteFile(filepath.Join(c, "General"), []byte("display_name = Master\n"), 0600); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(c, "Slaves"), []byte("+ node\ndisplay_name = Node\n"), 0600); err != nil {
		t.Fatal(err)
	}
	dest := filepath.Join(t.TempDir(), "out")
	validator := filepath.Join(t.TempDir(), "validator")
	if err := os.WriteFile(validator, []byte("#!/bin/sh\necho '{\"version\":1,\"rrdFiles\":1,\"missing\":[]}'\n"), 0700); err != nil {
		t.Fatal(err)
	}
	a, err := importSnapshot(root, dest, validator, time.Second)
	if err != nil {
		t.Fatal(err)
	}
	b, err := importSnapshot(root, dest, validator, time.Second)
	if err != nil {
		t.Fatal(err)
	}
	x, err := os.Stat(filepath.Join(a, "data/group/target~node.rrd"))
	if err != nil {
		t.Fatal(err)
	}
	y, err := os.Stat(filepath.Join(b, "data/group/target~node.rrd"))
	if err != nil || !os.SameFile(x, y) {
		t.Fatal("expected hardlink", err)
	}
	if _, err = importSnapshot(root, filepath.Join(root, "out"), validator, time.Second); err == nil {
		t.Fatal("overlap accepted")
	}
	if err = os.WriteFile(filepath.Join(d, "group/target~node.rrd"), []byte("changed"), 0600); err != nil {
		t.Fatal(err)
	}
	cpath, err := importSnapshot(root, dest, validator, time.Second)
	if err != nil {
		t.Fatal(err)
	}
	z, err := os.Stat(filepath.Join(cpath, "data/group/target~node.rrd"))
	if err != nil || os.SameFile(x, z) {
		t.Fatal("changed data reused", err)
	}
}

func TestImportQuotaBoundaries(t *testing.T) {
	q := &importQuota{maxBytes: 10, maxFiles: 2}
	if err := q.add(4, 4); err != nil {
		t.Fatal(err)
	}
	if err := q.add(6, 6); err != nil {
		t.Fatal(err)
	}
	if err := q.add(0, 1); err == nil {
		t.Fatal("file count exceeded")
	}
	q = &importQuota{maxBytes: 10, maxFiles: 3}
	if err := q.add(5, 4); err == nil {
		t.Fatal("file limit exceeded")
	}
	if err := q.add(-1, 4); err == nil {
		t.Fatal("negative size accepted")
	}
	if err := q.add(4, 4); err != nil {
		t.Fatal(err)
	}
	if err := q.add(7, 7); err == nil {
		t.Fatal("total limit exceeded")
	}
	if q.count != 1 || q.total != 4 {
		t.Fatal("failed reservation changed quota")
	}
}

func TestImportOversizePreservesCurrent(t *testing.T) {
	c, d := fixture(t)
	root := filepath.Dir(c)
	for _, name := range []string{"General", "Slaves"} {
		if err := os.WriteFile(filepath.Join(c, name), nil, 0600); err != nil {
			t.Fatal(err)
		}
	}
	validator := filepath.Join(t.TempDir(), "validator")
	if err := os.WriteFile(validator, []byte("#!/bin/sh\necho '{\"version\":1,\"rrdFiles\":1,\"missing\":[]}'\n"), 0700); err != nil {
		t.Fatal(err)
	}
	dest := filepath.Join(t.TempDir(), "dest")
	first, err := importSnapshot(root, dest, validator, time.Second)
	if err != nil {
		t.Fatal(err)
	}
	for _, tc := range []struct {
		path string
		size int64
	}{{filepath.Join(c, "General"), maxConfig + 1}, {filepath.Join(d, "group/target~node.rrd"), maxRRD + 1}} {
		original, err := os.ReadFile(tc.path)
		if err != nil {
			t.Fatal(err)
		}
		if err = os.Truncate(tc.path, tc.size); err != nil {
			t.Fatal(err)
		}
		if _, err = importSnapshot(root, dest, validator, time.Second); err == nil {
			t.Fatalf("accepted oversized %s", tc.path)
		}
		link, err := os.Readlink(filepath.Join(dest, "current"))
		if err != nil || filepath.Join(dest, link) != first {
			t.Fatal("limit failure changed current")
		}
		if err = os.WriteFile(tc.path, original, 0600); err != nil {
			t.Fatal(err)
		}
	}
}

func TestImportScanLimitAndSizedHash(t *testing.T) {
	_, d := fixture(t)
	if err := os.WriteFile(filepath.Join(d, "other.rrd"), []byte("x"), 0600); err != nil {
		t.Fatal(err)
	}
	root, err := openDir(d)
	if err != nil {
		t.Fatal(err)
	}
	defer root.Close()
	if _, err = scanLimit(root, 1); err == nil {
		t.Fatal("file count limit not enforced")
	}
	if files, err := scanLimit(root, 2); err != nil || len(files) != 2 {
		t.Fatalf("boundary rejected: %v", err)
	}
	f, err := os.Open(filepath.Join(d, "other.rrd"))
	if err != nil {
		t.Fatal(err)
	}
	defer f.Close()
	if _, err = hashSized(f, io.Discard, 0); err == nil {
		t.Fatal("growth not detected")
	}
	if _, err = f.Seek(0, io.SeekStart); err != nil {
		t.Fatal(err)
	}
	if _, err = hashSized(f, io.Discard, 2); err == nil {
		t.Fatal("short read not detected")
	}
}
