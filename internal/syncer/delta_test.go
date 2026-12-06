package syncer

import (
	"archive/tar"
	"bytes"
	"os"
	"path/filepath"
	"testing"
)

func TestDeltaPullAndIntegrity(t *testing.T) {
	o, cmd, data := options(t)
	path := filepath.Join(data, "group/target~node.rrd")
	original := bytes.Repeat([]byte("sample-data-1234"), 32768)
	if err := os.WriteFile(path, original, 0600); err != nil {
		t.Fatal(err)
	}
	first, err := pull(o, cmd)
	if err != nil {
		t.Fatal(err)
	}
	changed := bytes.Clone(original)
	copy(changed[80000:], []byte("updated values"))
	if err = os.WriteFile(path, changed, 0600); err != nil {
		t.Fatal(err)
	}
	prev, baseline, meta, err := previousFiles(o.destination)
	if err != nil {
		t.Fatal(err)
	}
	signatures := deltaSignatures(prev, baseline)
	if signatures[deltaPrefix+"group/target~node.rrd"] == "" {
		t.Fatal("missing signature")
	}
	c, _ := fixture(t)
	var archive bytes.Buffer
	if err = produce(c, data, &archive, signatures); err != nil {
		t.Fatal(err)
	}
	tr := tar.NewReader(bytes.NewReader(archive.Bytes()))
	found := false
	for {
		h, e := tr.Next()
		if e != nil {
			break
		}
		if h.Name == "delta/group/target~node.rrd" {
			found = true
			if h.Size >= int64(len(changed)) {
				t.Fatal("delta too large")
			}
		}
	}
	if !found {
		t.Fatal("delta not emitted")
	}
	stage := t.TempDir()
	if err = receive(bytes.NewReader(archive.Bytes()), stage, prev, baseline, meta); err != nil {
		t.Fatal(err)
	}
	got, err := os.ReadFile(filepath.Join(stage, "data/group/target~node.rrd"))
	if err != nil || !bytes.Equal(got, changed) {
		t.Fatal("incorrect reconstruction", err)
	}
	old, err := os.ReadFile(filepath.Join(first, "data/group/target~node.rrd"))
	if err != nil || !bytes.Equal(old, original) {
		t.Fatal("previous generation changed", err)
	}
	if err = receive(bytes.NewReader(archive.Bytes()[:archive.Len()-2048]), t.TempDir(), prev, baseline, meta); err == nil {
		t.Fatal("truncated archive accepted")
	}
	// A stale or corrupt base must never produce a publishable reconstruction.
	basePath := filepath.Join(first, "data/group/target~node.rrd")
	if err = os.WriteFile(basePath, changed, 0600); err != nil {
		t.Fatal(err)
	}
	if err = receive(bytes.NewReader(archive.Bytes()), t.TempDir(), prev, baseline, meta); err == nil {
		t.Fatal("accepted mismatched base")
	}
	if err = os.WriteFile(basePath, original, 0600); err != nil {
		t.Fatal(err)
	}
	second, err := pull(o, cmd)
	if err != nil {
		t.Fatal(err)
	}
	got, err = os.ReadFile(filepath.Join(second, "data/group/target~node.rrd"))
	if err != nil || !bytes.Equal(got, changed) {
		t.Fatal("pull result", err)
	}
}

func TestDeltaFallsBackToFullFile(t *testing.T) {
	c, d := fixture(t)
	path := filepath.Join(d, "group/target~node.rrd")
	previous := t.TempDir()
	if err := os.MkdirAll(filepath.Join(previous, "group"), 0700); err != nil {
		t.Fatal(err)
	}
	old := bytes.Repeat([]byte("A"), 3*deltaBlock)
	if err := os.WriteFile(filepath.Join(previous, "group/target~node.rrd"), old, 0600); err != nil {
		t.Fatal(err)
	}
	f, err := os.Open(filepath.Join(previous, "group/target~node.rrd"))
	if err != nil {
		t.Fatal(err)
	}
	hash, err := hashFile(f, nil)
	f.Close()
	if err != nil {
		t.Fatal(err)
	}
	baseline := deltaSignatures(previous, map[string]string{"group/target~node.rrd": hash})
	for _, content := range [][]byte{bytes.Repeat([]byte("B"), len(old)), old[:len(old)-1]} {
		if err = os.WriteFile(path, content, 0600); err != nil {
			t.Fatal(err)
		}
		var stream bytes.Buffer
		if err = produce(c, d, &stream, baseline); err != nil {
			t.Fatal(err)
		}
		tr := tar.NewReader(&stream)
		found := false
		for {
			h, e := tr.Next()
			if e != nil {
				break
			}
			if h.Name == "data/group/target~node.rrd" {
				found = true
			}
			if h.Name == "delta/group/target~node.rrd" {
				t.Fatal("unexpected delta")
			}
		}
		if !found {
			t.Fatal("full file missing")
		}
	}
}
