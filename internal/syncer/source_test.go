package syncer

import (
	"archive/tar"
	"bytes"
	"crypto/sha256"
	"encoding/hex"
	"io"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func fixture(t *testing.T) (string, string) {
	t.Helper()
	root := t.TempDir()
	c, d := filepath.Join(root, "config"), filepath.Join(root, "data")
	if err := os.MkdirAll(c, 0700); err != nil {
		t.Fatal(err)
	}
	if err := os.MkdirAll(filepath.Join(d, "group"), 0700); err != nil {
		t.Fatal(err)
	}
	values := map[string]string{
		"Database":     "step = 300\npings = 20\nAVERAGE 0.5 1 10\n",
		"General":      "display_name = Master\npassword = DONT_SEND\n@include /config/pathnames\n",
		"Slaves":       "+ node\ndisplay_name = Node\nsecret = DONT_SEND\n",
		"Targets":      "+ group\n++ target\nhost = example.test\n",
		"Presentation": "+ overview\nrange = 10h\n",
	}
	for k, v := range values {
		if err := os.WriteFile(filepath.Join(c, k), []byte(v), 0600); err != nil {
			t.Fatal(err)
		}
	}
	if err := os.WriteFile(filepath.Join(d, "group", "target~node.rrd"), []byte("synthetic rrd"), 0600); err != nil {
		t.Fatal(err)
	}
	return c, d
}

func unpack(t *testing.T, data []byte) map[string]string {
	t.Helper()
	result := map[string]string{}
	r := tar.NewReader(bytes.NewReader(data))
	for {
		h, err := r.Next()
		if err == io.EOF {
			break
		}
		if err != nil {
			t.Fatal(err)
		}
		b, err := io.ReadAll(r)
		if err != nil {
			t.Fatal(err)
		}
		result[h.Name] = string(b)
	}
	return result
}

func TestProduceAndIncrement(t *testing.T) {
	c, d := fixture(t)
	var b bytes.Buffer
	if err := produce(c, d, &b, nil); err != nil {
		t.Fatal(err)
	}
	entries := unpack(t, b.Bytes())
	if entries["data/group/target~node.rrd"] != "synthetic rrd" {
		t.Fatal(entries)
	}
	if strings.Contains(b.String(), "DONT_SEND") {
		t.Fatal("secret sent")
	}
	sum := sha256.Sum256([]byte("synthetic rrd"))
	digest := hex.EncodeToString(sum[:])
	b.Reset()
	if err := produce(c, d, &b, map[string]string{"group/target~node.rrd": digest}); err != nil {
		t.Fatal(err)
	}
	entries = unpack(t, b.Bytes())
	if entries["reuse/group/target~node.rrd"] != digest {
		t.Fatal(entries)
	}
	if _, ok := entries["data/group/target~node.rrd"]; ok {
		t.Fatal("unexpected data transfer")
	}
}

func TestUnsafeInput(t *testing.T) {
	c, d := fixture(t)
	path := filepath.Join(d, "group", "target~node.rrd")
	if err := os.Remove(path); err != nil {
		t.Fatal(err)
	}
	if err := os.Symlink("/etc/passwd", path); err != nil {
		t.Fatal(err)
	}
	if err := produce(c, d, io.Discard, nil); err == nil {
		t.Fatal("accepted symlink")
	}
	link := filepath.Join(filepath.Dir(c), "alias")
	if err := os.Symlink(c, link); err != nil {
		t.Fatal(err)
	}
	if _, err := openDir(link); err == nil {
		t.Fatal("accepted symlinked root")
	}
}

func TestRunValidation(t *testing.T) {
	c, d := fixture(t)
	if err := Run([]string{"source", "--config-dir", c, "--data-dir", d}, strings.NewReader("null"), io.Discard); err == nil {
		t.Fatal("accepted null baseline")
	}
	if err := Run([]string{"source", "--config-dir", c, "--data-dir", d}, strings.NewReader("{}"), io.Discard); err != nil {
		t.Fatal(err)
	}
}

func TestSkipsRuntimeCaches(t *testing.T) {
	c, d := fixture(t)
	if err := os.WriteFile(filepath.Join(d, "group", "target.node.slave_cache"), []byte("cache"), 0600); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(d, "group", "target.node.slave_cache207"), []byte("temporary cache"), 0600); err != nil {
		t.Fatal(err)
	}
	if err := os.MkdirAll(filepath.Join(d, "__sortercache"), 0700); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(d, "__sortercache", "data.FPing.storable"), []byte("cache"), 0600); err != nil {
		t.Fatal(err)
	}
	var b bytes.Buffer
	if err := produce(c, d, &b, nil); err != nil {
		t.Fatal(err)
	}
	entries := unpack(t, b.Bytes())
	if _, ok := entries["data/group/target~node.rrd"]; !ok {
		t.Fatal("missing rrd entry")
	}
	for k := range entries {
		if strings.Contains(k, "slave_cache") || strings.Contains(k, "__sortercache") {
			t.Fatalf("unexpected cache entry in archive: %s", k)
		}
	}
}

func TestRejectsInvalidRuntimeCacheEntries(t *testing.T) {
	for _, name := range []string{"target.slave_cache207extra", "target.slave_cache.207"} {
		t.Run(name, func(t *testing.T) {
			c, d := fixture(t)
			if err := os.WriteFile(filepath.Join(d, "group", name), []byte("invalid"), 0600); err != nil {
				t.Fatal(err)
			}
			if err := produce(c, d, io.Discard, nil); err == nil {
				t.Fatal("accepted invalid cache entry")
			}
		})
	}
	t.Run("symlink", func(t *testing.T) {
		c, d := fixture(t)
		if err := os.Symlink("/etc/passwd", filepath.Join(d, "group", "target.slave_cache207")); err != nil {
			t.Fatal(err)
		}
		if err := produce(c, d, io.Discard, nil); err == nil {
			t.Fatal("accepted cache symlink")
		}
	})
}
