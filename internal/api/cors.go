package api

import (
	"fmt"
	"net/http"
	"net/url"
	"strings"
)

// ParseAllowedOrigins accepts exact HTTP(S) browser origins, not URL paths.
func ParseAllowedOrigins(raw string) ([]string, error) {
	var origins []string
	for _, part := range strings.Split(raw, ",") {
		origin := strings.TrimSpace(part)
		if origin == "" {
			continue
		}
		u, err := url.Parse(origin)
		if err != nil || (u.Scheme != "http" && u.Scheme != "https") ||
			u.Host == "" || u.Hostname() == "" || strings.Contains(u.Host, "*") ||
			u.User != nil || u.Path != "" || u.RawQuery != "" || u.ForceQuery ||
			u.Fragment != "" || u.Opaque != "" {
			return nil, fmt.Errorf("expected an exact HTTP(S) origin without a path")
		}
		origins = append(origins, origin)
	}
	return origins, nil
}

// WithCORS permits anonymous read-only browser requests from selected origins.
// It does not restrict access by non-browser clients.
func WithCORS(next http.Handler, origins []string) http.Handler {
	allowed := make(map[string]struct{}, len(origins))
	for _, origin := range origins {
		allowed[origin] = struct{}{}
	}
	if len(allowed) == 0 {
		return next
	}
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Add("Vary", "Origin")
		origin := r.Header.Get("Origin")
		_, ok := allowed[origin]
		preflight := r.Method == http.MethodOptions && r.Header.Get("Access-Control-Request-Method") != ""
		if preflight {
			w.Header().Add("Vary", "Access-Control-Request-Method")
			w.Header().Add("Vary", "Access-Control-Request-Headers")
			if !ok || r.Header.Get("Access-Control-Request-Method") != http.MethodGet ||
				!allowedCORSHeaders(r.Header.Get("Access-Control-Request-Headers")) {
				http.Error(w, "CORS request denied", http.StatusForbidden)
				return
			}
			w.Header().Set("Access-Control-Allow-Origin", origin)
			w.Header().Set("Access-Control-Allow-Methods", "GET")
			w.Header().Set("Access-Control-Allow-Headers", "Accept, If-None-Match")
			w.Header().Set("Access-Control-Max-Age", "600")
			w.WriteHeader(http.StatusNoContent)
			return
		}
		if ok && r.Method == http.MethodGet {
			w.Header().Set("Access-Control-Allow-Origin", origin)
			w.Header().Set("Access-Control-Expose-Headers", "ETag, Last-Modified, Retry-After")
		}
		next.ServeHTTP(w, r)
	})
}

func allowedCORSHeaders(raw string) bool {
	for _, header := range strings.Split(raw, ",") {
		switch strings.ToLower(strings.TrimSpace(header)) {
		case "", "accept", "if-none-match":
		default:
			return false
		}
	}
	return true
}
