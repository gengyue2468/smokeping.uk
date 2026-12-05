package syncer

import (
	"bytes"
	"crypto/sha256"
	"encoding/hex"
	"fmt"
	"io"
	"os"
	"path/filepath"
	"testing"
)

func benchSourceFixture(tb testing.TB, files, size int) (string, string, map[string]string) {
	tb.Helper()
	root := tb.TempDir()
	config := filepath.Join(root, "config")
	data := filepath.Join(root, "data")
	if err := os.MkdirAll(filepath.Join(data, "group"), 0700); err != nil {
		tb.Fatal(err)
	}
	if err := os.MkdirAll(config, 0700); err != nil {
		tb.Fatal(err)
	}
	values := map[string]string{
		"Database":     "step = 300\npings = 20\nAVERAGE 0.5 1 2016\n",
		"General":      "display_name = Master\n",
		"Slaves":       "",
		"Targets":      "+ group\n++ target\nhost = example.test\n",
		"Presentation": "+ overview\nrange = 10h\n",
	}
	for name, content := range values {
		if err := os.WriteFile(filepath.Join(config, name), []byte(content), 0600); err != nil {
			tb.Fatal(err)
		}
	}
	content := bytes.Repeat([]byte{0x5a}, size)
	sum := sha256.Sum256(content)
	digest := hex.EncodeToString(sum[:])
	baseline := map[string]string{}
	for i := 0; i < files; i++ {
		name := fmt.Sprintf("t%03d.rrd", i)
		if err := os.WriteFile(filepath.Join(data, "group", name), content, 0600); err != nil {
			tb.Fatal(err)
		}
		baseline["group/"+name] = digest
	}
	return config, data, baseline
}

// BenchmarkReadChecksums100k measures the metadata path that replaces hashing
// the previous generation: parse 100k SHA-256/size/mtime records from JSON.
func BenchmarkReadChecksums100k(b *testing.B) {
	root := b.TempDir()
	files := make(map[string]fileMeta, 100000)
	for i := 0; i < 100000; i++ {
		name := fmt.Sprintf("data/group%d/target%d.rrd", i/1000, i)
		files[name] = fileMeta{SHA256: fmt.Sprintf("%064x", i), Size: 100 << 10, Mtime: 1700000000000000000}
	}
	if err := writeChecksums(root, files); err != nil {
		b.Fatal(err)
	}
	b.ReportAllocs()
	b.ResetTimer()
	for i := 0; i < b.N; i++ {
		if got := readChecksums(root); len(got) != len(files) {
			b.Fatalf("got %d entries", len(got))
		}
	}
}

// BenchmarkProduceUnchanged measures the steady state where every RRD is
// already present on the receiving side: one read + hash per file, no temp file.
func BenchmarkProduceUnchanged(b *testing.B) {
	const files, size = 64, 64 << 10
	config, data, baseline := benchSourceFixture(b, files, size)
	b.SetBytes(int64(files * size))
	b.ReportAllocs()
	b.ResetTimer()
	for i := 0; i < b.N; i++ {
		if err := produce(config, data, io.Discard, baseline); err != nil {
			b.Fatal(err)
		}
	}
}

// BenchmarkProduceChanged measures the cold path where every file must be
// streamed into the archive: hash read + second read, still no temp file.
func BenchmarkProduceChanged(b *testing.B) {
	const files, size = 64, 64 << 10
	config, data, _ := benchSourceFixture(b, files, size)
	b.SetBytes(int64(files * size))
	b.ReportAllocs()
	b.ResetTimer()
	for i := 0; i < b.N; i++ {
		if err := produce(config, data, io.Discard, nil); err != nil {
			b.Fatal(err)
		}
	}
}

type benchWriter struct{}

func (benchWriter) Write(p []byte) (int, error) { return len(p), nil }

type benchReader struct{ io.Reader }

func benchCopyFile(b *testing.B, size int64, pooled bool) {
	b.Helper()
	path := filepath.Join(b.TempDir(), "input")
	if err := os.WriteFile(path, bytes.Repeat([]byte{0x5a}, int(size)), 0600); err != nil {
		b.Fatal(err)
	}
	f, err := os.Open(path)
	if err != nil {
		b.Fatal(err)
	}
	defer f.Close()
	b.SetBytes(size)
	b.ReportAllocs()
	b.ResetTimer()
	for i := 0; i < b.N; i++ {
		if _, err = f.Seek(0, io.SeekStart); err != nil {
			b.Fatal(err)
		}
		if pooled {
			_, err = copySized(benchWriter{}, benchReader{f}, size)
		} else {
			_, err = io.Copy(benchWriter{}, io.LimitReader(benchReader{f}, size))
		}
		if err != nil {
			b.Fatal(err)
		}
	}
}

// BenchmarkCopySized1MiB uses the sync pool buffer (1 MiB).
func BenchmarkCopySized1MiB(b *testing.B) { benchCopyFile(b, 8<<20, true) }

// BenchmarkCopyDefault uses io.Copy's 32 KiB fallback buffer.
func BenchmarkCopyDefault(b *testing.B) { benchCopyFile(b, 8<<20, false) }
