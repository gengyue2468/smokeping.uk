package reader

import (
	"context"
	"errors"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"sync/atomic"
	"testing"
	"time"
)

type stalledRRD struct {
	started chan struct{}
	release chan struct{}
	calls   atomic.Int32
}

func (r *stalledRRD) Last(string) (int64, map[string]float64, error) {
	r.calls.Add(1)
	r.started <- struct{}{}
	<-r.release
	return fixedTime, map[string]float64{}, nil
}
func (*stalledRRD) Fetch(string, string, int64, int64, int64) (int64, int64, []string, [][]float64, error) {
	panic("unexpected fetch")
}

func TestSyncAndCacheWhileHistoryWorkersBusy(t *testing.T) {
	e, root := fixture(t)
	if err := os.WriteFile(e.syncManifest, []byte(`{"version":1,"completedAt":123}`), 0600); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(root, "data/Group/Site.rrd"), nil, 0600); err != nil {
		t.Fatal(err)
	}
	if _, _, err := e.respond("/v1/targets"); err != nil {
		t.Fatal(err)
	}
	blocked := &stalledRRD{started: make(chan struct{}, 4), release: make(chan struct{})}
	e.rrd = blocked
	h := handler(e)
	done := make(chan struct{}, 4)
	for i := 0; i < 4; i++ {
		go func() {
			h.ServeHTTP(httptest.NewRecorder(), httptest.NewRequest("GET", "/v1/summary", nil))
			done <- struct{}{}
		}()
	}
	for i := 0; i < 4; i++ {
		select {
		case <-blocked.started:
		case <-time.After(time.Second):
			t.Fatal("worker did not start")
		}
	}
	for _, uri := range []string{"/v1/sync", "/v1/targets"} {
		result := make(chan int, 1)
		go func() {
			w := httptest.NewRecorder()
			h.ServeHTTP(w, httptest.NewRequest("GET", uri, nil))
			result <- w.Code
		}()
		select {
		case code := <-result:
			if code != http.StatusOK {
				t.Fatalf("%s: %d", uri, code)
			}
		case <-time.After(time.Second):
			close(blocked.release)
			t.Fatalf("%s blocked", uri)
		}
	}
	w := httptest.NewRecorder()
	h.ServeHTTP(w, httptest.NewRequest("GET", "/v1/summary", nil))
	if w.Code != http.StatusServiceUnavailable || w.Header().Get("Cache-Control") != "no-store" {
		t.Fatalf("overload: %d %v", w.Code, w.Header())
	}
	close(blocked.release)
	for i := 0; i < 4; i++ {
		<-done
	}
}

func TestCancelledRequestDoesNotCache(t *testing.T) {
	e, root := fixture(t)
	if err := os.WriteFile(filepath.Join(root, "data/Group/Site.rrd"), nil, 0600); err != nil {
		t.Fatal(err)
	}
	blocked := &stalledRRD{started: make(chan struct{}, 1), release: make(chan struct{})}
	e.rrd = blocked
	ctx, cancel := context.WithCancel(context.Background())
	done := make(chan error, 1)
	go func() { _, _, err := e.respondContext(ctx, "/v1/summary"); done <- err }()
	<-blocked.started
	cancel()
	close(blocked.release)
	if err := <-done; err != context.Canceled {
		t.Fatalf("got %v", err)
	}
	e.mu.RLock()
	n := len(e.cache)
	e.mu.RUnlock()
	if n != 0 {
		t.Fatal("cancelled result was cached")
	}
}

type countingRRD struct{ calls atomic.Int32 }

func (*countingRRD) Last(string) (int64, map[string]float64, error) {
	return fixedTime, map[string]float64{}, nil
}
func (r *countingRRD) Fetch(_ string, _ string, start, end, step int64) (int64, int64, []string, [][]float64, error) {
	r.calls.Add(1)
	return start, step, []string{"median"}, make([][]float64, (end-start)/step), nil
}

func TestRelativeHistoryCacheExpiresAtStep(t *testing.T) {
	e, root := fixture(t)
	if err := os.WriteFile(filepath.Join(root, "data/Group/Site.rrd"), nil, 0600); err != nil {
		t.Fatal(err)
	}
	now := fixedTime + 299
	e.now = func() time.Time { return time.Unix(now, 0) }
	r := &countingRRD{}
	e.rrd = r
	uri := "/v1/history?target=Group.Site&sources=master&range=3h&points=100"
	if _, _, err := e.respond(uri); err != nil {
		t.Fatal(err)
	}
	if _, _, err := e.respond(uri); err != nil {
		t.Fatal(err)
	}
	if r.calls.Load() != 1 {
		t.Fatal("expected cached result")
	}
	now++
	if _, _, err := e.respond(uri); err != nil {
		t.Fatal(err)
	}
	if r.calls.Load() != 2 {
		t.Fatal("relative window did not advance")
	}
}

type stalledFetch struct {
	calls   atomic.Int32
	started chan struct{}
	release chan struct{}
}

func (*stalledFetch) Last(string) (int64, map[string]float64, error) {
	return fixedTime, map[string]float64{}, nil
}
func (r *stalledFetch) Fetch(_ string, _ string, start, end, step int64) (int64, int64, []string, [][]float64, error) {
	r.calls.Add(1)
	r.started <- struct{}{}
	<-r.release
	return start, step, []string{"median"}, make([][]float64, (end-start)/step), nil
}
func generationFixture(t *testing.T) (*reader, string) {
	t.Helper()
	e, root := fixture(t)
	gens := filepath.Join(root, "generations")
	id := strings.Repeat("a", 32)
	gen := filepath.Join(gens, id)
	if err := os.MkdirAll(gen, 0700); err != nil {
		t.Fatal(err)
	}
	for _, name := range []string{"config", "data"} {
		if err := os.Rename(filepath.Join(root, name), filepath.Join(gen, name)); err != nil {
			t.Fatal(err)
		}
	}
	if err := os.WriteFile(filepath.Join(gen, "data/Group/Site.rrd"), nil, 0600); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(root, ".reader-readers.lock"), nil, 0600); err != nil {
		t.Fatal(err)
	}
	if err := os.Symlink("generations/"+id, filepath.Join(root, "current")); err != nil {
		t.Fatal(err)
	}
	e.root = root
	return e, root
}
func TestSharedHistorySurvivesOneWaiterCancellation(t *testing.T) {
	e, _ := generationFixture(t)
	r := &stalledFetch{started: make(chan struct{}, 2), release: make(chan struct{})}
	e.rrd = r
	uri := "/v1/history?target=Group.Site&sources=master&range=3h&points=100"
	ctx, cancel := context.WithCancel(context.Background())
	first := make(chan error, 1)
	second := make(chan error, 1)
	go func() { _, _, err := e.respondContext(ctx, uri); first <- err }()
	<-r.started
	go func() { _, _, err := e.respondContext(context.Background(), uri); second <- err }()
	joined := false
	for i := 0; i < 100; i++ {
		e.mu.Lock()
		for _, f := range e.flights {
			if f.waiters == 2 {
				joined = true
			}
		}
		e.mu.Unlock()
		if joined {
			break
		}
		time.Sleep(time.Millisecond)
	}
	if !joined {
		close(r.release)
		t.Fatal("second request did not join")
	}
	cancel()
	if err := <-first; err != context.Canceled {
		t.Fatalf("cancel: %v", err)
	}
	close(r.release)
	if err := <-second; err != nil {
		t.Fatal(err)
	}
	if r.calls.Load() != 1 {
		t.Fatalf("fetch calls: %d", r.calls.Load())
	}
}

func TestCancelledFetchesRemainBounded(t *testing.T) {
	e, _ := generationFixture(t)
	r := &stalledFetch{started: make(chan struct{}, 8), release: make(chan struct{})}
	e.rrd = r
	base := "/v1/history?target=Group.Site&sources=master&range=3h&points="
	for i := 0; i < 4; i++ {
		ctx, cancel := context.WithCancel(context.Background())
		done := make(chan error, 1)
		go func(n int) { _, _, err := e.respondContext(ctx, base+strconv.Itoa(100+n)); done <- err }(i)
		<-r.started
		cancel()
		if err := <-done; err != context.Canceled {
			t.Fatalf("cancel: %v", err)
		}
	}
	_, _, err := e.respondContext(context.Background(), base+"105")
	var requestErr requestError
	if !errors.As(err, &requestErr) || requestErr.status != 503 {
		close(r.release)
		t.Fatalf("expected bounded work, got %v", err)
	}
	close(r.release)
	for i := 0; i < 1000; i++ {
		if len(e.flightSlots) == 0 {
			return
		}
		time.Sleep(time.Millisecond)
	}
	t.Fatal("cancelled workers did not finish")
}

func TestCachedHistoryBypassesBusyWork(t *testing.T) {
	e, root := generationFixture(t)
	if err := os.WriteFile(filepath.Join(root, "generations", strings.Repeat("a", 32), "data/sync-manifest.json"), []byte(`{"version":1,"completedAt":123}`), 0600); err != nil {
		t.Fatal(err)
	}
	e.rrd = &countingRRD{}
	base := "/v1/history?target=Group.Site&sources=master&range=3h&points="
	if _, _, err := e.respond(base + "100"); err != nil {
		t.Fatal(err)
	}
	r := &stalledFetch{started: make(chan struct{}, 4), release: make(chan struct{})}
	e.rrd = r
	done := make(chan error, 4)
	for i := 0; i < 4; i++ {
		go func(n int) {
			_, _, err := e.respondContext(context.Background(), base+strconv.Itoa(101+n))
			done <- err
		}(i)
	}
	for i := 0; i < 4; i++ {
		select {
		case <-r.started:
		case err := <-done:
			close(r.release)
			t.Fatalf("request ended before all workers started: %v", err)
		case <-time.After(time.Second):
			close(r.release)
			t.Fatal("workers did not start")
		}
	}
	h := handler(e)
	for _, uri := range []string{base + "100", "/v1/sync"} {
		w := httptest.NewRecorder()
		h.ServeHTTP(w, httptest.NewRequest("GET", uri, nil))
		if w.Code != 200 {
			close(r.release)
			t.Fatalf("%s: %d", uri, w.Code)
		}
	}
	w := httptest.NewRecorder()
	h.ServeHTTP(w, httptest.NewRequest("GET", base+"105", nil))
	if w.Code != 503 {
		close(r.release)
		t.Fatalf("expected 503, got %d", w.Code)
	}
	close(r.release)
	for i := 0; i < 4; i++ {
		if err := <-done; err != nil {
			t.Fatal(err)
		}
	}
}
