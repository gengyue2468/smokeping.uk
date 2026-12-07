package reader

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"syscall"
	"testing"
	"time"
)

type blockingRRD struct {
	once    sync.Once
	started chan struct{}
	resume  chan struct{}
	paths   []string
}

func (r *blockingRRD) Last(path string) (int64, map[string]float64, error) {
	r.paths = append(r.paths, path)
	r.once.Do(func() { close(r.started); <-r.resume })
	return fixedTime, map[string]float64{}, nil
}
func (*blockingRRD) Fetch(string, string, int64, int64, int64) (int64, int64, []string, [][]float64, error) {
	panic("unexpected fetch")
}

func TestRoutesAndSync(t *testing.T) {
	e, _ := fixture(t)
	targetsJSON, _, err := e.respond("/v1/targets")
	if err != nil || !strings.Contains(string(targetsJSON), `"host":"test.example"`) {
		t.Fatalf("targets: %s %v", targetsJSON, err)
	}
	if _, _, err = e.respond("/v1/targets?unexpected=1"); err == nil {
		t.Fatal("unknown parameter accepted")
	}
	if _, _, err = e.respond("/v1/sync"); err == nil {
		t.Fatal("missing manifest accepted")
	}
	if err = os.WriteFile(e.syncManifest, []byte(`{"version":1,"completedAt":123,"files":2}`), 0600); err != nil {
		t.Fatal(err)
	}
	status, _, err := e.respond("/v1/sync")
	if err != nil || !strings.Contains(string(status), `"completedAt":123`) {
		t.Fatalf("sync: %s %v", status, err)
	}
	if err = os.WriteFile(e.syncManifest, []byte(`{"version":2,"completedAt":123}`), 0600); err != nil {
		t.Fatal(err)
	}
	e.now = func() time.Time { return time.Unix(fixedTime+31, 0) }
	if _, _, err = e.respond("/v1/sync"); err == nil {
		t.Fatal("unsupported manifest accepted")
	}
}

func TestLegacyRouteAliasesAreRejected(t *testing.T) {
	e, _ := fixture(t)
	for _, path := range []string{
		"/api/smokeping/targets",
		"/smokeping/targets",
		"/api/v1/targets",
	} {
		if _, _, err := e.respond(path); err == nil {
			t.Fatalf("legacy route accepted: %s", path)
		}
	}
}

func TestRoutesRequireGET(t *testing.T) {
	e, _ := fixture(t)
	req := httptest.NewRequest(http.MethodPost, "/v1/targets", nil)
	res := httptest.NewRecorder()
	handler(e).ServeHTTP(res, req)
	if res.Code != http.StatusMethodNotAllowed || res.Header().Get("Allow") != http.MethodGet {
		t.Fatalf("POST response = %d, Allow %q", res.Code, res.Header().Get("Allow"))
	}
}

func TestSyncManifestPublicWhitelistAndSafeInteger(t *testing.T) {
	for _, tc := range []struct {
		name, manifest string
		valid          bool
	}{
		{"normal", `{"version":1,"completedAt":123,"path":"/secret/location","token":"secret"}`, true},
		{"max_safe", `{"version":1,"completedAt":9007199254740991}`, true},
		{"unsafe", `{"version":1,"completedAt":9007199254740992}`, false},
		{"fraction", `{"version":1,"completedAt":1.5}`, false},
		{"zero", `{"version":1,"completedAt":0}`, false},
		{"missing", `{"version":1}`, false},
	} {
		t.Run(tc.name, func(t *testing.T) {
			e, _ := fixture(t)
			if err := os.WriteFile(e.syncManifest, []byte(tc.manifest), 0600); err != nil {
				t.Fatal(err)
			}
			body, _, err := e.respond("/v1/sync")
			if !tc.valid {
				if err == nil {
					t.Fatalf("accepted invalid manifest: %s", body)
				}
				return
			}
			if err != nil {
				t.Fatal(err)
			}
			var result map[string]json.RawMessage
			if err = json.Unmarshal(body, &result); err != nil {
				t.Fatal(err)
			}
			if len(result) != 2 || result["version"] == nil || result["completedAt"] == nil {
				t.Fatalf("unexpected public fields: %s", body)
			}
		})
	}
}

func TestGenerationPinAndCache(t *testing.T) {
	e, root := fixture(t)
	id1, id2 := strings.Repeat("a", 32), strings.Repeat("b", 32)
	gens := filepath.Join(root, "generations")
	if err := os.Mkdir(gens, 0700); err != nil {
		t.Fatal(err)
	}
	g1, g2 := filepath.Join(gens, id1), filepath.Join(gens, id2)
	if err := os.Mkdir(g1, 0700); err != nil {
		t.Fatal(err)
	}
	for _, name := range []string{"config", "data"} {
		if err := os.Rename(filepath.Join(root, name), filepath.Join(g1, name)); err != nil {
			t.Fatal(err)
		}
	}
	_, root2 := fixture(t)
	if err := os.Rename(root2, g2); err != nil {
		t.Fatal(err)
	}
	for _, g := range []string{g1, g2} {
		if err := os.WriteFile(filepath.Join(g, "data", "sync-manifest.json"), []byte(`{"version":1,"completedAt":123}`), 0600); err != nil {
			t.Fatal(err)
		}
	}
	if err := os.WriteFile(filepath.Join(g2, "config", "General"), []byte("display_name = Second\n"), 0600); err != nil {
		t.Fatal(err)
	}
	lock := filepath.Join(root, ".reader-readers.lock")
	if err := os.WriteFile(lock, nil, 0600); err != nil {
		t.Fatal(err)
	}
	if err := os.Symlink("generations/"+id1, filepath.Join(root, "current")); err != nil {
		t.Fatal(err)
	}
	e.root = root
	first, _, err := e.respond("/v1/targets")
	if err != nil || !strings.Contains(string(first), "Master Node") {
		t.Fatalf("first: %s %v", first, err)
	}
	reader := &blockingRRD{started: make(chan struct{}), resume: make(chan struct{})}
	e.rrd = reader
	// latest() skips librrd for non-regular paths, so create the series files
	// the fixture configuration advertises before starting the request.
	for _, name := range []string{"Site.rrd", "Site~agent.rrd"} {
		if err = os.WriteFile(filepath.Join(g1, "data", "Group", name), nil, 0644); err != nil {
			t.Fatal(err)
		}
	}
	done := make(chan error, 1)
	go func() { _, _, err := e.respond("/v1/summary"); done <- err }()
	<-reader.started
	if err = os.Symlink("generations/"+id2, filepath.Join(root, "next")); err != nil {
		t.Fatal(err)
	}
	if err = os.Rename(filepath.Join(root, "next"), filepath.Join(root, "current")); err != nil {
		t.Fatal(err)
	}
	updated, _, err := e.respond("/v1/targets")
	if err != nil || !strings.Contains(string(updated), "Second") {
		t.Fatalf("new generation while old request active: %s %v", updated, err)
	}
	f, err := os.Open(lock)
	if err != nil {
		t.Fatal(err)
	}
	defer f.Close()
	if err = syscall.Flock(int(f.Fd()), syscall.LOCK_EX|syscall.LOCK_NB); err == nil {
		t.Fatal("cleanup lock acquired while request is reading")
	}
	close(reader.resume)
	if err = <-done; err != nil {
		t.Fatal(err)
	}
	e.mu.RLock()
	_, oldCached := e.cache["/v1/summary?"]
	e.mu.RUnlock()
	if oldCached {
		t.Fatal("old generation response polluted current cache")
	}
	for _, path := range reader.paths {
		if !strings.HasPrefix(path, g1+string(os.PathSeparator)) {
			t.Fatalf("mixed generation: %s", path)
		}
	}
	if err = os.Symlink("generations/"+id1, filepath.Join(root, "next")); err != nil {
		t.Fatal(err)
	}
	if err = os.Rename(filepath.Join(root, "next"), filepath.Join(root, "current")); err != nil {
		t.Fatal(err)
	}
	release, err := e.pinGeneration()
	if err != nil {
		t.Fatal(err)
	}
	if err = syscall.Flock(int(f.Fd()), syscall.LOCK_EX|syscall.LOCK_NB); err == nil {
		t.Fatal("cleanup lock acquired while reader pinned")
	}
	if err = os.Symlink("generations/"+id2, filepath.Join(root, "next")); err != nil {
		t.Fatal(err)
	}
	if err = os.Rename(filepath.Join(root, "next"), filepath.Join(root, "current")); err != nil {
		t.Fatal(err)
	}
	if e.config != filepath.Join(g1, "config") || e.data != filepath.Join(g1, "data") {
		t.Fatal("generation changed while pinned")
	}
	release()
	second, _, err := e.respond("/v1/targets")
	if err != nil || !strings.Contains(string(second), "Second") {
		t.Fatalf("second: %s %v", second, err)
	}
	if e.data != filepath.Join(g2, "data") {
		t.Fatal("data not switched")
	}
	body, _, err := e.respond("/v1/sync")
	if err != nil || !strings.Contains(string(body), `"generation":"`+id2+`"`) {
		t.Fatalf("generation sync: %s %v", body, err)
	}
}

func TestLongHistoryAggregation(t *testing.T) {
	e, root := fixture(t)
	db := filepath.Join(root, "config", "Database")
	b, err := os.ReadFile(db)
	if err != nil {
		t.Fatal(err)
	}
	if err = os.WriteFile(db, []byte(strings.ReplaceAll(string(b), "2000", "200000")), 0600); err != nil {
		t.Fatal(err)
	}
	if err = os.WriteFile(filepath.Join(root, "data", "Group", "Site.rrd"), nil, 0600); err != nil {
		t.Fatal(err)
	}
	e.rrd = &fakeRRD{}
	body, _, err := e.respond("/v1/history?target=Group.Site&sources=master&range=360d&points=100")
	if err != nil {
		t.Fatal(err)
	}
	var result struct {
		Series []struct {
			Rows [][]any `json:"rows"`
		} `json:"series"`
	}
	if err = json.Unmarshal(body, &result); err != nil {
		t.Fatal(err)
	}
	if len(result.Series) != 1 || len(result.Series[0].Rows) > 100 || len(result.Series[0].Rows) == 0 {
		t.Fatalf("unexpected rows: %d", len(result.Series[0].Rows))
	}
}

func TestNativeLongHistory(t *testing.T) {
	e, root := fixture(t)
	db := filepath.Join(root, "config", "Database")
	b, err := os.ReadFile(db)
	if err != nil {
		t.Fatal(err)
	}
	if err = os.WriteFile(db, []byte(strings.ReplaceAll(string(b), "2000", "5000")), 0600); err != nil {
		t.Fatal(err)
	}
	createRRD(t, filepath.Join(root, "data", "Group", "Site.rrd"))
	body, _, err := e.respond("/v1/history?target=Group.Site&sources=master&range=10d&points=100")
	if err != nil {
		t.Fatal(err)
	}
	var result struct {
		Series []struct {
			Rows [][]any `json:"rows"`
		} `json:"series"`
	}
	if err = json.Unmarshal(body, &result); err != nil {
		t.Fatal(err)
	}
	if len(result.Series) != 1 || len(result.Series[0].Rows) == 0 || len(result.Series[0].Rows) > 100 {
		t.Fatal("invalid native aggregation")
	}
}

func TestTargetHostPreservesOriginalValue(t *testing.T) {
	for _, host := range []string{"Site.EXAMPLE.TEST.", "Site.example.test", "Site.EXAMPLE.TEST"} {
		e, root := fixture(t)
		p := filepath.Join(root, "config", "Targets")
		b, err := os.ReadFile(p)
		if err != nil {
			t.Fatal(err)
		}
		if err = os.WriteFile(p, []byte(strings.ReplaceAll(string(b), "test.example", host)), 0600); err != nil {
			t.Fatal(err)
		}
		body, _, err := e.respond("/v1/targets")
		if err != nil || !strings.Contains(string(body), `"host":"`+host+`"`) {
			t.Fatalf("%s: %s %v", host, body, err)
		}
	}
}

func TestSyncConditionalRefreshAndFailure(t *testing.T) {
	e, _ := fixture(t)
	h := handler(e)
	if err := os.WriteFile(e.syncManifest, []byte(`{"version":1,"completedAt":123}`), 0600); err != nil {
		t.Fatal(err)
	}
	first := httptest.NewRecorder()
	h.ServeHTTP(first, httptest.NewRequest("GET", "/v1/sync", nil))
	tag := first.Header().Get("ETag")
	conditional := func() *httptest.ResponseRecorder {
		req := httptest.NewRequest("GET", "/v1/sync", nil)
		req.Header.Set("If-None-Match", tag)
		result := httptest.NewRecorder()
		h.ServeHTTP(result, req)
		return result
	}
	if got := conditional(); got.Code != 304 || got.Body.Len() != 0 || got.Header().Get("Cache-Control") != "private, no-cache" {
		t.Fatalf("conditional: %d %v", got.Code, got.Header())
	}
	if err := os.WriteFile(e.syncManifest, []byte(`{"version":1,"completedAt":124}`), 0600); err != nil {
		t.Fatal(err)
	}
	if got := conditional(); got.Code != 200 || got.Header().Get("ETag") == tag {
		t.Fatalf("changed sync: %d %s", got.Code, got.Body.String())
	}
	if err := os.Remove(e.syncManifest); err != nil {
		t.Fatal(err)
	}
	if got := conditional(); got.Code != 503 || got.Header().Get("Cache-Control") != "no-store" {
		t.Fatalf("failed sync: %d %v", got.Code, got.Header())
	}
}
