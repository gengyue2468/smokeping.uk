package reader

import (
	"encoding/json"
	"fmt"
	"math"
	"net"
	"net/http"
	"net/http/httptest"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"syscall"
	"testing"
	"time"
)

const fixedTime int64 = 1800000000

func fixture(t *testing.T) (*reader, string) {
	t.Helper()
	root := t.TempDir()
	config := filepath.Join(root, "config")
	data := filepath.Join(root, "data")
	if err := os.MkdirAll(filepath.Join(data, "Group"), 0755); err != nil {
		t.Fatal(err)
	}
	if err := os.Mkdir(config, 0755); err != nil {
		t.Fatal(err)
	}
	files := map[string]string{"Database": "step = 300\npings = 2\nAVERAGE 0.5 1 2000\nMIN 0.5 12 2000\nMAX 0.5 12 2000\n", "General": "@include /config/pathnames\ndisplay_name = Master Node\n", "Slaves": "+ agent\ndisplay_name = Agent\ncolor = abc123\n", "Targets": "probe = FPing\nslaves = agent\n+ Group\nmenu = Region\n++ Site\nhost = test.example\n", "Presentation": "+ overview\nrange = 10h\n+ detail\n\"Last 3 hours\" 3h\n+ charts\n++ loss\nmenu = Loss\nsorter = Loss(entries=>5)\n++ max\nsorter = Max(entries=>5)\n"}
	for name, s := range files {
		if err := os.WriteFile(filepath.Join(config, name), []byte(s), 0644); err != nil {
			t.Fatal(err)
		}
	}
	e, err := newReader(config, data, nativeRRD{})
	if err != nil {
		t.Fatal(err)
	}
	e.now = func() time.Time { return time.Unix(fixedTime, 0) }
	return e, root
}

func TestGracefulSignal(t *testing.T) {
	_, root := fixture(t)
	binary := filepath.Join(t.TempDir(), "smokeping-reader")
	if out, err := exec.Command("go", "build", "-o", binary, "../../cmd/smokeping-reader").CombinedOutput(); err != nil {
		t.Fatalf("build: %v %s", err, out)
	}
	l, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatal(err)
	}
	addr := l.Addr().String()
	_ = l.Close()
	cmd := exec.Command(binary, "-listen", addr, "-config", filepath.Join(root, "config"), "-data", filepath.Join(root, "data"))
	if err := cmd.Start(); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = cmd.Process.Kill() })
	client := &http.Client{Timeout: time.Second}
	ready := false
	for i := 0; i < 100; i++ {
		resp, err := client.Get("http://" + addr + "/v1/targets")
		if err == nil {
			_ = resp.Body.Close()
			ready = resp.StatusCode == 200
			break
		}
		time.Sleep(20 * time.Millisecond)
	}
	if !ready {
		t.Fatal("server did not start")
	}
	if err := cmd.Process.Signal(syscall.SIGTERM); err != nil {
		t.Fatal(err)
	}
	done := make(chan error, 1)
	go func() { done <- cmd.Wait() }()
	select {
	case err := <-done:
		if err != nil {
			t.Fatalf("shutdown: %v", err)
		}
	case <-time.After(5 * time.Second):
		t.Fatal("shutdown timed out")
	}
}
func createRRD(t *testing.T, path string) {
	t.Helper()
	dir := t.TempDir()
	src := filepath.Join(dir, "create.c")
	bin := filepath.Join(dir, "create")
	code := `#include <rrd.h>
#include <stdio.h>
int main(int argc, char **argv) {
 const char *args[]={"DS:median:GAUGE:600:0:U", "DS:loss:GAUGE:600:0:U", "DS:uptime:GAUGE:600:0:U", "DS:ping1:GAUGE:600:0:U", "DS:ping2:GAUGE:600:0:U", "RRA:AVERAGE:0.5:1:2000", "RRA:MIN:0.5:12:2000", "RRA:MAX:0.5:12:2000"};
 if(rrd_create_r(argv[1],300,1799998200,8,args)) {fprintf(stderr,"%s",rrd_get_error());return 1;}
 const char *updates[]={"1799998500:0.012:1:100:0.010:0.014", "1799998800:0.020:0:200:0.015:0.025", "1799999100:0.030:2:300:0.020:0.040", "1799999400:0.040:0:400:0.030:0.050", "1799999700:0.050:0:500:0.040:0.060", "1800000000:0.060:0:600:0.050:0.070"};
 if(rrd_update_r(argv[1],NULL,6,updates)) {fprintf(stderr,"%s",rrd_get_error());return 2;} return 0;
}`
	if err := os.WriteFile(src, []byte(code), 0600); err != nil {
		t.Fatal(err)
	}
	if out, err := exec.Command("gcc", src, "-lrrd", "-o", bin).CombinedOutput(); err != nil {
		t.Fatalf("gcc: %v %s", err, out)
	}
	if out, err := exec.Command(bin, path).CombinedOutput(); err != nil {
		t.Fatalf("create: %v %s", err, out)
	}
}
func decode(t *testing.T, b []byte) map[string]any {
	t.Helper()
	var x map[string]any
	if err := json.Unmarshal(b, &x); err != nil {
		t.Fatal(err)
	}
	return x
}
func TestNativeEndpoints(t *testing.T) {
	e, root := fixture(t)
	createRRD(t, filepath.Join(root, "data/Group/Site.rrd"))
	body, _, err := e.respond("/v1/targets")
	if err != nil {
		t.Fatal(err)
	}
	m := decode(t, body)
	if m["step"] != float64(300) || len(m["targets"].([]any)) != 3 {
		t.Fatal(m)
	}
	n := m["targets"].([]any)[2].(map[string]any)
	if n["probe"] != "FPing" || len(n["sources"].([]any)) != 2 {
		t.Fatal(n)
	}
	body, _, err = e.respond("/v1/summary")
	if err != nil {
		t.Fatal(err)
	}
	samples := decode(t, body)["samples"].([]any)
	first := samples[0].(map[string]any)
	if first["available"] != true || first["updatedAt"] != float64(fixedTime) || math.Abs(first["medianMs"].(float64)-60) > 0.00001 || first["lossPercent"] != float64(0) {
		t.Fatal(first)
	}
	if samples[1].(map[string]any)["available"] != false {
		t.Fatal(samples[1])
	}
	body, _, err = e.respond("/v1/history?target=Group.Site&sources=master,agent&range=3h&points=100")
	if err != nil {
		t.Fatal(err)
	}
	history := decode(t, body)
	series := history["series"].([]any)
	s := series[0].(map[string]any)
	if s["available"] != true || s["nativeStep"] != float64(300) || len(s["rows"].([]any)) == 0 || series[1].(map[string]any)["available"] != false {
		t.Fatal(s)
	}
	rows := s["rows"].([]any)
	last := rows[len(rows)-1].([]any)
	if last[0] != float64(60) || last[1] != float64(0) {
		t.Fatalf("last row %#v", last)
	}
	stats := s["statistics"].(map[string]any)["medianMs"].(map[string]any)
	if stats["last"] != float64(60) || stats["knownPoints"].(float64) < 5 {
		t.Fatal(stats)
	}
}
func TestValidationAndSecurity(t *testing.T) {
	e, root := fixture(t)
	tests := []struct {
		uri    string
		status int
		code   string
	}{{"/bad", 404, "not_found"}, {"/v1/targets?a=1", 400, "unknown_parameter"}, {"/v1/targets?a=1&a=2", 400, "duplicate_parameter"}, {"/v1/history?target=../etc&sources=master", 400, "invalid_selection"}, {"/v1/history?target=Group.Site&sources=master,master", 400, "invalid_sources"}, {"/v1/history?target=Group.Site&sources=unknown", 404, "series_not_found"}, {"/v1/history?target=Group.Site&sources=master&points=99", 400, "invalid_parameter"}, {"/v1/history?target=Group.Site&sources=master&cf=LAST", 400, "invalid_cf"}, {"/v1/history?target=Group.Site&sources=master&start=1799990000&range=3h", 400, "invalid_range"}, {"/v1/targets?" + strings.Repeat("a", 2048), 414, "uri_too_long"}}
	for _, tc := range tests {
		t.Run(tc.code+tc.uri[:min(len(tc.uri), 20)], func(t *testing.T) {
			_, _, err := e.respond(tc.uri)
			r, ok := err.(requestError)
			if !ok || r.status != tc.status || r.code != tc.code {
				t.Fatalf("%v", err)
			}
		})
	}
	outside := filepath.Join(root, "outside")
	if err := os.Mkdir(outside, 0755); err != nil {
		t.Fatal(err)
	}
	p := filepath.Join(root, "data/Group/Site.rrd")
	if err := os.Symlink(filepath.Join(outside, "file.rrd"), p); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(outside, "file.rrd"), []byte("x"), 0600); err != nil {
		t.Fatal(err)
	}
	_, _, err := e.respond("/v1/history?target=Group.Site&sources=master")
	if r, ok := err.(requestError); !ok || r.status != 404 {
		t.Fatalf("symlink: %v", err)
	}
}
func TestHTTPCacheAndReload(t *testing.T) {
	e, root := fixture(t)
	now := time.Unix(fixedTime, 0)
	e.now = func() time.Time { return now }
	h := handler(e)
	get := func(tag string) *httptest.ResponseRecorder {
		r := httptest.NewRequest("GET", "/v1/targets", nil)
		r.Header.Set("If-None-Match", tag)
		w := httptest.NewRecorder()
		h.ServeHTTP(w, r)
		return w
	}
	a := get("")
	if a.Code != 200 || a.Header().Get("ETag") == "" {
		t.Fatal(a)
	}
	b := get("W/" + a.Header().Get("ETag"))
	if b.Code != 304 || b.Body.Len() != 0 {
		t.Fatal(b)
	}
	if err := os.WriteFile(filepath.Join(root, "config/General"), []byte("display_name = Changed\n"), 0644); err != nil {
		t.Fatal(err)
	}
	if c := get(""); c.Body.String() != a.Body.String() {
		t.Fatal("cache changed early")
	}
	now = now.Add(31 * time.Second)
	c := get("")
	if c.Body.String() == a.Body.String() || c.Header().Get("ETag") == a.Header().Get("ETag") {
		t.Fatal("manifest not reloaded")
	}
	w := httptest.NewRecorder()
	h.ServeHTTP(w, httptest.NewRequest("POST", "/v1/targets", nil))
	if w.Code != 405 {
		t.Fatal(w.Code)
	}
}
func TestConfigFailClosed(t *testing.T) {
	for _, tc := range []struct{ name, content string }{{"Targets", "@include /etc/passwd\n"}, {"Targets", "+ A\n+++ C\nhost = x\n"}, {"Targets", "+ A\nhost = x\nmultihost = example\n"}, {"Targets", "+ A\nhost = x\nslaves = nobody\n"}, {"Database", "step = 300\npings = 200\nAVERAGE 0.5 1 10\n"}, {"Presentation", "+ charts\n++ bad\nsorter = Exec(entries=>4)\n"}} {
		t.Run(fmt.Sprint(tc), func(t *testing.T) {
			e, root := fixture(t)
			if err := os.WriteFile(filepath.Join(root, "config", tc.name), []byte(tc.content), 0644); err != nil {
				t.Fatal(err)
			}
			_, _, err := e.respond("/v1/targets")
			if err == nil {
				t.Fatal("accepted invalid configuration")
			}
		})
	}
}

type fakeRRD struct{ calls int }

func (f *fakeRRD) Last(string) (int64, map[string]float64, error) {
	f.calls++
	return fixedTime, map[string]float64{"median": 0.01, "loss": 1, "ping1": 0.01, "ping2": math.NaN()}, nil
}
func (f *fakeRRD) Fetch(_ string, _ string, start, end, step int64) (int64, int64, []string, [][]float64, error) {
	f.calls++
	rows := make([][]float64, 0)
	for s := start + step; s <= end; s += step {
		rows = append(rows, []float64{float64((s-start)/step) / 1000, 1, math.NaN()})
	}
	return start, step, []string{"median", "loss", "ping1"}, rows, nil
}
func TestAggregationAndCacheBounds(t *testing.T) {
	e, root := fixture(t)
	if err := os.WriteFile(filepath.Join(root, "data/Group/Site.rrd"), nil, 0600); err != nil {
		t.Fatal(err)
	}
	fake := &fakeRRD{}
	e.rrd = fake
	// Force additional aggregation by advertising only a small native archive;
	// the mock returns the same dense native data librrd could return.
	if err := e.configuration(); err != nil {
		t.Fatal(err)
	}
	e.manifest.Archives = []Archive{{CF: "AVERAGE", Steps: 1, Rows: 5000, Resolution: 300}}
	uri := "/v1/history?target=Group.Site&sources=master&range=30h&points=100"
	b, tag, err := e.respond(uri)
	if err != nil {
		t.Fatal(err)
	}
	s := decode(t, b)["series"].([]any)[0].(map[string]any)
	if s["step"] != float64(1200) || s["nativeStep"] != float64(300) || len(s["rows"].([]any)) > 100 {
		t.Fatal(s)
	}
	row := s["rows"].([]any)[0].([]any)
	if row[0] == nil || row[1] != float64(50) || row[2] != nil || row[3] != nil {
		t.Fatal(row)
	}
	_, tag2, err := e.respond(uri)
	if err != nil || tag != tag2 || fake.calls != 1 {
		t.Fatalf("cache %d %v", fake.calls, err)
	}
	for i := 100; i < 180; i++ {
		_, _, err = e.respond(fmt.Sprintf("/v1/history?target=Group.Site&sources=master&range=3h&points=%d", i))
		if err != nil {
			t.Fatal(err)
		}
	}
	if e.lru.Len() > 64 || e.bytes > 16*1024*1024 {
		t.Fatalf("cache bounds %d %d", e.lru.Len(), e.bytes)
	}
}
func TestNativeMinMax(t *testing.T) {
	e, root := fixture(t)
	createRRD(t, filepath.Join(root, "data/Group/Site.rrd"))
	for _, cf := range []string{"MIN", "MAX"} {
		b, _, err := e.respond("/v1/history?target=Group.Site&sources=master&range=3h&cf=" + cf)
		if err != nil {
			t.Fatal(err)
		}
		s := decode(t, b)["series"].([]any)[0].(map[string]any)
		if s["nativeStep"] != float64(3600) || s["step"].(float64) < 3600 {
			t.Fatal(s)
		}
	}
}

func TestSummaryCacheExpiresAtStaleBoundary(t *testing.T) {
	e, root := fixture(t)
	if err := os.WriteFile(filepath.Join(root, "data/Group/Site.rrd"), nil, 0600); err != nil {
		t.Fatal(err)
	}
	fake := &fakeRRD{}
	e.rrd = fake
	now := time.Unix(fixedTime+890, 0)
	e.now = func() time.Time { return now }
	first, tag, err := e.respond("/v1/summary")
	if err != nil {
		t.Fatal(err)
	}
	samples := decode(t, first)["samples"].([]any)
	if samples[0].(map[string]any)["stale"] != false {
		t.Fatal("sample already stale")
	}
	count := fake.calls
	now = time.Unix(fixedTime+900, 0)
	_, tag2, err := e.respond("/v1/summary")
	if err != nil || tag2 != tag || fake.calls != count {
		t.Fatal("cache expired early", err)
	}
	now = time.Unix(fixedTime+901, 0)
	last, tag3, err := e.respond("/v1/summary")
	if err != nil || tag3 == tag || fake.calls == count || decode(t, last)["samples"].([]any)[0].(map[string]any)["stale"] != true {
		t.Fatal("stale boundary not reflected", err)
	}
}
