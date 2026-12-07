package api

import (
	"context"
	"io"
	"net/http"
	"net/http/httptest"
	"net/url"
	"strings"
	"sync/atomic"
	"testing"
	"time"
)

func testGateway(t *testing.T, fn http.HandlerFunc) (http.Handler, *httptest.Server) {
	t.Helper()
	upstream := httptest.NewServer(fn)
	t.Cleanup(upstream.Close)
	h, err := New(upstream.URL)
	if err != nil {
		t.Fatal(err)
	}
	return h, upstream
}

func request(h http.Handler, method, uri string) *httptest.ResponseRecorder {
	r := httptest.NewRequest(method, uri, nil)
	w := httptest.NewRecorder()
	h.ServeHTTP(w, r)
	return w
}

func TestRoutesAreFixedAndHistoryIsCanonical(t *testing.T) {
	h, _ := testGateway(t, func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path != "/v1/history" {
			t.Errorf("path = %q", r.URL.Path)
		}
		if got := r.URL.Query().Get("sources"); got != "a,m,z" {
			t.Errorf("sources = %q", got)
		}
		if r.Header.Get("X-Forwarded-For") != "" || r.Header.Get("Cookie") != "" {
			t.Error("client headers were forwarded")
		}
		w.Header().Set("ETag", `"reader"`)
		_, _ = io.WriteString(w, `{"ok":true}`)
	})
	w := request(h, "GET", "/api/smokeping/history?target=x&sources=z,m,a")
	if w.Code != http.StatusOK || w.Header().Get("ETag") != `"reader"` {
		t.Fatalf("status=%d headers=%v", w.Code, w.Header())
	}
	if got := w.Header().Get("Cache-Control"); got != "private, no-cache" {
		t.Fatalf("cache = %q", got)
	}
}

func TestTargetsPassThroughAndForwardETag(t *testing.T) {
	h, _ := testGateway(t, func(w http.ResponseWriter, r *http.Request) {
		if r.Header.Get("If-None-Match") == `"reader"` {
			w.Header().Set("ETag", `"reader"`)
			w.WriteHeader(http.StatusNotModified)
			return
		}
		w.Header().Set("ETag", `"reader"`)
		_, _ = io.WriteString(w, `{"targets":[{"host":"foo.example"},{"host":"other.example"}]}`)
	})
	w := request(h, "GET", "/api/smokeping/targets")
	if w.Code != 200 || !strings.Contains(w.Body.String(), `"host":"foo.example"`) {
		t.Fatalf("unexpected body: %s", w.Body.String())
	}
	tag := w.Header().Get("ETag")
	r := httptest.NewRequest("GET", "/api/smokeping/targets", nil)
	r.Header.Set("If-None-Match", tag)
	w = httptest.NewRecorder()
	h.ServeHTTP(w, r)
	if w.Code != http.StatusNotModified || w.Body.Len() != 0 || w.Header().Get("Cache-Control") != "private, no-cache" {
		t.Fatalf("304 response: %d %q", w.Code, w.Body.String())
	}
}

func TestStrictValidation(t *testing.T) {
	var calls atomic.Int32
	h, _ := testGateway(t, func(w http.ResponseWriter, r *http.Request) { calls.Add(1); _, _ = io.WriteString(w, `{}`) })
	for _, tc := range []struct {
		method, uri string
		status      int
	}{
		{"POST", "/api/smokeping/targets", 405}, {"GET", "/api/smokeping/nope", 400},
		{"GET", "/api/smokeping/targets?a=1", 400}, {"GET", "/api/smokeping/history?target=a&target=b", 400},
		{"GET", "/api/smokeping/summary?" + strings.Repeat("a=1&", 11), 400},
		{"GET", "/api/smokeping/targets?" + strings.Repeat("a", maxURI), 400},
	} {
		w := request(h, tc.method, tc.uri)
		if w.Code != tc.status || w.Header().Get("Cache-Control") != noStore {
			t.Errorf("%s %s: status=%d cache=%q", tc.method, tc.uri[:min(len(tc.uri), 40)], w.Code, w.Header().Get("Cache-Control"))
		}
	}
	if calls.Load() != 0 {
		t.Fatalf("upstream calls = %d", calls.Load())
	}
}

func TestUpstreamFailuresAreOpaqueAndNoStore(t *testing.T) {
	h, upstream := testGateway(t, func(w http.ResponseWriter, r *http.Request) {
		http.Error(w, "database /private/path", http.StatusInternalServerError)
	})
	w := request(h, "GET", "/api/smokeping/summary")
	if w.Code != 502 || w.Body.String() != `{"error":"upstream_unavailable"}` || w.Header().Get("Cache-Control") != noStore {
		t.Fatalf("response = %d %q %v", w.Code, w.Body.String(), w.Header())
	}
	upstream.Close()
	w = request(h, "GET", "/api/smokeping/sync")
	if w.Code != 502 || strings.Contains(w.Body.String(), "connect") {
		t.Fatalf("network error leaked: %d %q", w.Code, w.Body.String())
	}
}

func TestReaderClientErrorAnd304(t *testing.T) {
	h, _ := testGateway(t, func(w http.ResponseWriter, r *http.Request) {
		if r.Header.Get("If-None-Match") != `"old"` {
			t.Errorf("conditional header = %q", r.Header.Get("If-None-Match"))
		}
		w.Header().Set("ETag", `"old"`)
		w.WriteHeader(http.StatusNotModified)
	})
	r := httptest.NewRequest("GET", "/api/smokeping/summary", nil)
	r.Header.Set("If-None-Match", `"old"`)
	w := httptest.NewRecorder()
	h.ServeHTTP(w, r)
	if w.Code != 304 || w.Header().Get("ETag") != `"old"` || w.Body.Len() != 0 {
		t.Fatalf("response = %d %q %v", w.Code, w.Body.String(), w.Header())
	}
}

func TestTargetsPreserveNumericPrecision(t *testing.T) {
	h, _ := testGateway(t, func(w http.ResponseWriter, r *http.Request) {
		_, _ = io.WriteString(w, `{"targets":[{"host":"foo.example","rows":9007199254740993}]}`)
	})
	w := request(h, "GET", "/api/smokeping/targets")
	if !strings.Contains(w.Body.String(), `"rows":9007199254740993`) {
		t.Fatalf("numeric literal changed: %s", w.Body.String())
	}
}

func TestInvalidUpstream(t *testing.T) {
	for _, raw := range []string{"", "http://user@example.test", "http://example.test/?x=1", "relative"} {
		if raw == "" {
			continue
		} // Empty deliberately selects the documented default.
		if _, err := New(raw); err == nil {
			t.Errorf("accepted %q", raw)
		}
	}
}

func TestRedirectIsNotFollowed(t *testing.T) {
	var redirected atomic.Bool
	h, _ := testGateway(t, func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path == "/next" {
			redirected.Store(true)
			_, _ = io.WriteString(w, `{}`)
			return
		}
		w.Header().Set("Location", "/next")
		w.WriteHeader(http.StatusFound)
	})
	w := request(h, "GET", "/api/smokeping/summary")
	if w.Code != http.StatusBadGateway || redirected.Load() {
		t.Fatalf("status=%d followed=%v", w.Code, redirected.Load())
	}
}

func TestHTTPSUpstreamIsAccepted(t *testing.T) {
	if _, err := New("https://reader.tailnet.example:9109/reader"); err != nil {
		t.Fatalf("https upstream rejected: %v", err)
	}
}

func TestUpstreamBasePath(t *testing.T) {
	var got string
	u := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) { got = r.URL.Path; _, _ = io.WriteString(w, `{}`) }))
	defer u.Close()
	parsed, _ := url.Parse(u.URL)
	h, err := New(parsed.String() + "/reader")
	if err != nil {
		t.Fatal(err)
	}
	request(h, "GET", "/api/smokeping/sync")
	if got != "/reader/v1/sync" {
		t.Fatalf("path = %q", got)
	}
}

func TestUpstreamEscapedBasePathIsNotDoubleEscaped(t *testing.T) {
	var got string
	u := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		got = r.URL.EscapedPath()
		_, _ = io.WriteString(w, `{}`)
	}))
	defer u.Close()
	parsed, _ := url.Parse(u.URL)
	h, err := New(parsed.String() + "/reader%20dir")
	if err != nil {
		t.Fatal(err)
	}
	request(h, "GET", "/api/smokeping/sync")
	if got != "/reader%20dir/v1/sync" {
		t.Fatalf("escaped path = %q", got)
	}
}

func TestOversizedUpstreamBodyIsRejected(t *testing.T) {
	h, _ := testGateway(t, func(w http.ResponseWriter, r *http.Request) {
		_, _ = io.WriteString(w, strings.Repeat("x", maxResponseLen+1))
	})
	w := request(h, "GET", "/api/smokeping/summary")
	if w.Code != http.StatusBadGateway {
		t.Fatalf("status = %d, want %d", w.Code, http.StatusBadGateway)
	}
	if w.Body.String() != `{"error":"upstream_unavailable"}` {
		t.Fatalf("body = %q", w.Body.String())
	}
}

func TestValidationErrorCodes(t *testing.T) {
	h, _ := testGateway(t, func(w http.ResponseWriter, r *http.Request) {
		_, _ = io.WriteString(w, `{}`)
	})
	for _, tc := range []struct {
		method, uri, body string
		status            int
	}{
		{"POST", "/api/smokeping/targets", `{"error":"method_not_allowed"}`, 405},
		{"GET", "/api/smokeping/nope", `{"error":"invalid_request"}`, 400},
	} {
		w := request(h, tc.method, tc.uri)
		if w.Code != tc.status || w.Body.String() != tc.body {
			t.Errorf("%s %s: status=%d body=%q", tc.method, tc.uri, w.Code, w.Body.String())
		}
	}
}

func TestOverloadKeepsSyncAvailable(t *testing.T) {
	started := make(chan struct{}, 8)
	release := make(chan struct{})
	h, _ := testGateway(t, func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path == "/v1/summary" {
			started <- struct{}{}
			<-release
		}
		_, _ = io.WriteString(w, `{}`)
	})
	done := make(chan int, 8)
	for i := 0; i < 8; i++ {
		go func() { done <- request(h, "GET", "/api/smokeping/summary").Code }()
	}
	for i := 0; i < 8; i++ {
		select {
		case <-started:
		case <-time.After(time.Second):
			t.Fatal("request did not reach upstream")
		}
	}
	w := request(h, "GET", "/api/smokeping/summary")
	if w.Code != http.StatusServiceUnavailable || w.Header().Get("Cache-Control") != noStore {
		t.Fatalf("overload: %d %v", w.Code, w.Header())
	}
	w = request(h, "GET", "/api/smokeping/sync")
	if w.Code != http.StatusOK {
		t.Fatalf("sync: %d", w.Code)
	}
	close(release)
	for i := 0; i < 8; i++ {
		if code := <-done; code != http.StatusOK {
			t.Fatalf("in flight: %d", code)
		}
	}
}

func TestReaderOverloadIsPreserved(t *testing.T) {
	h, _ := testGateway(t, func(w http.ResponseWriter, _ *http.Request) {
		w.Header().Set("Retry-After", "1")
		http.Error(w, "internal reader detail", http.StatusServiceUnavailable)
	})
	w := request(h, "GET", "/api/smokeping/history?target=x&sources=master")
	if w.Code != http.StatusServiceUnavailable || w.Header().Get("Retry-After") != "1" || w.Header().Get("Cache-Control") != noStore || strings.Contains(w.Body.String(), "internal reader") {
		t.Fatalf("overload response: %d %v %s", w.Code, w.Header(), w.Body.String())
	}
}

func TestGatewayCancelsUpstream(t *testing.T) {
	started := make(chan struct{})
	cancelled := make(chan struct{})
	h, _ := testGateway(t, func(w http.ResponseWriter, r *http.Request) { close(started); <-r.Context().Done(); close(cancelled) })
	ctx, cancel := context.WithCancel(context.Background())
	req := httptest.NewRequest("GET", "/api/smokeping/history?target=x&sources=master", nil).WithContext(ctx)
	done := make(chan struct{})
	go func() { h.ServeHTTP(httptest.NewRecorder(), req); close(done) }()
	<-started
	cancel()
	select {
	case <-cancelled:
	case <-time.After(time.Second):
		t.Fatal("upstream not cancelled")
	}
	<-done
}
