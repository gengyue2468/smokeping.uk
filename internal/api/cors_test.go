package api

import (
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func TestParseAllowedOrigins(t *testing.T) {
	for _, input := range []string{"*", "null", "https://*.example.com", "https://example.com/path", "https://user@example.com", "https://example.com?x=1"} {
		if _, err := ParseAllowedOrigins(input); err == nil {
			t.Errorf("expected invalid origin %q", input)
		}
	}
	origins, err := ParseAllowedOrigins("https://smokeping.uk, http://localhost:5173")
	if err != nil || len(origins) != 2 {
		t.Fatalf("unexpected origins %v: %v", origins, err)
	}
}

func TestCORS(t *testing.T) {
	allowed := "https://smokeping.uk"
	handler := WithCORS(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		w.Header().Set("Retry-After", "1")
		w.WriteHeader(http.StatusServiceUnavailable)
	}), []string{allowed})
	for _, tc := range []struct {
		name, method, origin, requestMethod, requestHeaders string
		status                                              int
		allow                                               bool
	}{
		{"allowed error", "GET", allowed, "", "", 503, true},
		{"untrusted get", "GET", "https://other.example", "", "", 503, false},
		{"allowed preflight", "OPTIONS", allowed, "GET", "if-none-match", 204, true},
		{"untrusted preflight", "OPTIONS", "https://other.example", "GET", "", 403, false},
		{"disallowed method", "OPTIONS", allowed, "POST", "", 403, false},
		{"disallowed header", "OPTIONS", allowed, "GET", "authorization", 403, false},
	} {
		t.Run(tc.name, func(t *testing.T) {
			req := httptest.NewRequest(tc.method, "/api/smokeping/summary", nil)
			req.Header.Set("Origin", tc.origin)
			req.Header.Set("Access-Control-Request-Method", tc.requestMethod)
			req.Header.Set("Access-Control-Request-Headers", tc.requestHeaders)
			rec := httptest.NewRecorder()
			handler.ServeHTTP(rec, req)
			if rec.Code != tc.status {
				t.Fatalf("status %d, want %d", rec.Code, tc.status)
			}
			if got := rec.Header().Get("Access-Control-Allow-Origin"); (got != "") != tc.allow || (got != "" && got != tc.origin) {
				t.Fatalf("unexpected allow origin %q", got)
			}
			if !strings.Contains(strings.Join(rec.Header().Values("Vary"), ","), "Origin") {
				t.Fatal("missing Vary: Origin")
			}
			if rec.Header().Get("Access-Control-Allow-Credentials") != "" {
				t.Fatal("unexpected credentials permission")
			}
			if tc.name == "allowed error" && !strings.Contains(rec.Header().Get("Access-Control-Expose-Headers"), "Retry-After") {
				t.Fatal("missing exposed Retry-After")
			}
		})
	}
}

func TestCORSDisabled(t *testing.T) {
	handler := WithCORS(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		w.WriteHeader(http.StatusOK)
	}), nil)
	req := httptest.NewRequest("GET", "/api/smokeping/summary", nil)
	req.Header.Set("Origin", "https://smokeping.uk")
	rec := httptest.NewRecorder()
	handler.ServeHTTP(rec, req)
	if rec.Header().Get("Access-Control-Allow-Origin") != "" {
		t.Fatal("unexpected CORS permission")
	}
}
