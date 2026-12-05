package reader

import (
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func benchmarkConfig(tb testing.TB, groups int) string {
	tb.Helper()
	dir := filepath.Join(tb.TempDir(), "config")
	if err := os.MkdirAll(dir, 0700); err != nil {
		tb.Fatal(err)
	}
	var targets strings.Builder
	targets.WriteString("probe = FPing\nslaves = node1\nmenu = Top\ntitle = Top\n")
	for i := 0; i < groups; i++ {
		fmt.Fprintf(&targets, "+ group%d\nmenu = Group %d\n++ target%d\nhost = target%d.example\nremark = synthetic\n",
			i, i, i, i)
	}
	files := map[string]string{
		"Database":     "step = 300\npings = 20\nAVERAGE 0.5 1 2016\nMIN 0.5 12 2016\nMAX 0.5 12 2016\n",
		"General":      "display_name = Master\n",
		"Slaves":       "+ node1\ndisplay_name = Node 1\ncolor = abc123\n",
		"Targets":      targets.String(),
		"Presentation": "+ overview\nrange = 10h\n+ detail\n\"Last 3 Hours\" 3h\n+ charts\n++ loss\nmenu = Loss\nsorter = Loss(entries=>10)\n",
	}
	for name, content := range files {
		if err := os.WriteFile(filepath.Join(dir, name), []byte(content), 0600); err != nil {
			tb.Fatal(err)
		}
	}
	return dir
}

func BenchmarkParseConfig(b *testing.B) {
	dir := benchmarkConfig(b, 200)
	b.ReportAllocs()
	b.ResetTimer()
	for i := 0; i < b.N; i++ {
		if _, err := parseConfig(dir); err != nil {
			b.Fatal(err)
		}
	}
}
