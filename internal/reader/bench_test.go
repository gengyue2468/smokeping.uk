package reader

import (
	"container/list"
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"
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

type benchmarkRRD struct{}

func (benchmarkRRD) Last(string) (int64, map[string]float64, error) {
	return fixedTime, map[string]float64{"median": .01}, nil
}
func (benchmarkRRD) Fetch(_ string, _ string, start, end, step int64) (int64, int64, []string, [][]float64, error) {
	rows := make([][]float64, (end-start)/step)
	for i := range rows {
		rows[i] = []float64{.01, 0, 100}
	}
	return start, step, []string{"median", "loss", "uptime"}, rows, nil
}

func BenchmarkReaderRequests(b *testing.B) {
	config := benchmarkConfig(b, 1)
	data := filepath.Join(b.TempDir(), "data")
	if err := os.MkdirAll(filepath.Join(data, "group0"), 0700); err != nil {
		b.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(data, "group0", "target0.rrd"), []byte("fixture"), 0600); err != nil {
		b.Fatal(err)
	}
	e, err := newReader(config, data, benchmarkRRD{})
	if err != nil {
		b.Fatal(err)
	}
	e.now = func() time.Time { return time.Unix(fixedTime, 0) }
	if err := os.WriteFile(e.syncManifest, []byte(`{"version":1,"completedAt":123}`), 0600); err != nil {
		b.Fatal(err)
	}
	history := "/v1/history?target=group0.target0&sources=master&range=3h&points=100"
	if _, _, err = e.respond(history); err != nil {
		b.Fatal(err)
	}
	b.Run("cache-hit", func(b *testing.B) {
		b.ReportAllocs()
		b.RunParallel(func(pb *testing.PB) {
			for pb.Next() {
				if _, _, err := e.respond(history); err != nil {
					b.Error(err)
				}
			}
		})
	})
	b.Run("history-miss", func(b *testing.B) {
		b.ReportAllocs()
		for i := 0; i < b.N; i++ {
			e.mu.Lock()
			e.cache = map[string]*list.Element{}
			e.lru.Init()
			e.bytes = 0
			e.mu.Unlock()
			if _, _, err := e.respond(history); err != nil {
				b.Fatal(err)
			}
		}
	})
	b.Run("sync", func(b *testing.B) {
		b.ReportAllocs()
		b.RunParallel(func(pb *testing.PB) {
			for pb.Next() {
				if _, _, err := e.respond("/v1/sync"); err != nil {
					b.Error(err)
				}
			}
		})
	})
}

type benchmarkSlowRRD struct{ started chan struct{} }

func (*benchmarkSlowRRD) Last(string) (int64, map[string]float64, error) {
	return fixedTime, map[string]float64{"median": .01}, nil
}
func (r *benchmarkSlowRRD) Fetch(_ string, _ string, start, end, step int64) (int64, int64, []string, [][]float64, error) {
	r.started <- struct{}{}
	time.Sleep(20 * time.Millisecond)
	rows := make([][]float64, (end-start)/step)
	for i := range rows {
		rows[i] = []float64{.01, 0, 100}
	}
	return start, step, []string{"median", "loss", "uptime"}, rows, nil
}

func BenchmarkSyncUnderSlowHistory(b *testing.B) {
	config := benchmarkConfig(b, 1)
	data := filepath.Join(b.TempDir(), "data")
	if err := os.MkdirAll(filepath.Join(data, "group0"), 0700); err != nil {
		b.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(data, "group0", "target0.rrd"), nil, 0600); err != nil {
		b.Fatal(err)
	}
	rrd := &benchmarkSlowRRD{started: make(chan struct{}, 1)}
	e, err := newReader(config, data, rrd)
	if err != nil {
		b.Fatal(err)
	}
	e.now = func() time.Time { return time.Unix(fixedTime, 0) }
	if err = os.WriteFile(e.syncManifest, []byte(`{"version":1,"completedAt":123}`), 0600); err != nil {
		b.Fatal(err)
	}
	if _, _, err = e.respond("/v1/targets"); err != nil {
		b.Fatal(err)
	}
	b.ReportAllocs()
	var total time.Duration
	b.ResetTimer()
	for i := 0; i < b.N; i++ {
		e.mu.Lock()
		e.cache = map[string]*list.Element{}
		e.lru.Init()
		e.bytes = 0
		e.mu.Unlock()
		done := make(chan error, 1)
		go func() {
			_, _, err := e.respond("/v1/history?target=group0.target0&sources=master&range=3h&points=100")
			done <- err
		}()
		<-rrd.started
		start := time.Now()
		_, _, err = e.respond("/v1/sync")
		total += time.Since(start)
		if err != nil {
			b.Fatal(err)
		}
		if err = <-done; err != nil {
			b.Fatal(err)
		}
	}
	b.ReportMetric(float64(total.Nanoseconds())/float64(b.N), "sync-ns/op")
}
