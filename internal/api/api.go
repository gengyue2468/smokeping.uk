// Package api exposes the small public read-only SmokePing API backed by a fixed reader.
package api

import (
	"errors"
	"io"
	"net/http"
	"net/url"
	"sort"
	"strings"
	"time"
)

const (
	defaultUpstream = "http://127.0.0.1:9109"
	maxURI          = 2048
	maxQueryFields  = 10
)

// New returns a handler which proxies only the public, read-only API to upstream.
func New(upstream string) (http.Handler, error) {
	if upstream == "" {
		upstream = defaultUpstream
	}
	u, err := url.Parse(upstream)
	if err != nil || (u.Scheme != "http" && u.Scheme != "https") || u.Host == "" || u.User != nil || u.RawQuery != "" || u.Fragment != "" {
		if err == nil {
			err = errors.New("upstream must be an absolute HTTP(S) URL without credentials, query, or fragment")
		}
		return nil, &url.Error{Op: "parse", URL: upstream, Err: err}
	}
	basePath := strings.TrimSuffix(u.Path, "/")
	baseRawPath := strings.TrimSuffix(u.EscapedPath(), "/")
	client := &http.Client{Transport: &http.Transport{
		Proxy: nil, ForceAttemptHTTP2: false, MaxIdleConns: 8, MaxIdleConnsPerHost: 8,
		IdleConnTimeout: 30 * time.Second, ResponseHeaderTimeout: 15 * time.Second,
	}, Timeout: 30 * time.Second, CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }}
	heavy := make(chan struct{}, 8)
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		_, valid := validRequest(r)
		if valid && r.Method == http.MethodGet && (r.URL.Path == "/api/smokeping/history" || r.URL.Path == "/api/smokeping/summary") {
			select {
			case heavy <- struct{}{}:
				defer func() { <-heavy }()
			case <-r.Context().Done():
				return
			default:
				w.Header().Set("Retry-After", "1")
				fail(w, http.StatusServiceUnavailable)
				return
			}
		}
		serve(w, r, u, basePath, baseRawPath, client)
	}), nil
}

func serve(w http.ResponseWriter, r *http.Request, upstream *url.URL, basePath, baseRawPath string, client *http.Client) {
	path, ok := validRequest(r)
	if !ok {
		fail(w, http.StatusBadRequest)
		return
	}
	if r.Method != http.MethodGet {
		w.Header().Set("Allow", http.MethodGet)
		fail(w, http.StatusMethodNotAllowed)
		return
	}

	q, err := url.ParseQuery(r.URL.RawQuery)
	if err != nil {
		fail(w, http.StatusBadRequest)
		return
	}
	if path == "history" {
		sources, exists := q["sources"]
		if exists {
			parts := strings.Split(sources[0], ",")
			sort.Strings(parts)
			q.Set("sources", strings.Join(parts, ","))
		}
	}

	target := *upstream
	target.Path = basePath + "/v1/" + path
	if baseRawPath != basePath {
		target.RawPath = baseRawPath + "/v1/" + path
	} else {
		target.RawPath = ""
	}
	target.RawQuery = q.Encode()
	req, err := http.NewRequestWithContext(r.Context(), http.MethodGet, target.String(), nil)
	if err != nil { // unreachable after validation, but never proxy a malformed request.
		fail(w, http.StatusBadGateway)
		return
	}
	req.Header.Set("Accept", "application/json")
	req.Header.Set("If-None-Match", r.Header.Get("If-None-Match"))
	resp, err := client.Do(req)
	if err != nil {
		fail(w, http.StatusBadGateway)
		return
	}
	defer resp.Body.Close()
	if resp.StatusCode >= 300 && resp.StatusCode < 400 && resp.StatusCode != http.StatusNotModified {
		fail(w, http.StatusBadGateway)
		return
	}

	copyResponse(w, resp)
}

const (
	noStore        = "no-store"
	maxResponseLen = 4 << 20
)

func validRequest(r *http.Request) (string, bool) {
	if len(r.RequestURI) > maxURI || r.URL.RawPath != "" {
		return "", false
	}
	paths := map[string]string{
		"/api/smokeping/targets": "targets", "/api/smokeping/summary": "summary",
		"/api/smokeping/history": "history", "/api/smokeping/sync": "sync",
	}
	name, ok := paths[r.URL.Path]
	if !ok {
		return "", false
	}
	q, err := url.ParseQuery(r.URL.RawQuery)
	if err != nil {
		return "", false
	}
	fields := 0
	for key, values := range q {
		fields += len(values)
		if len(values) != 1 || (name != "history" || !allowedHistory(key)) {
			return "", false
		}
	}
	if fields > maxQueryFields {
		return "", false
	}
	return name, true
}

func allowedHistory(key string) bool {
	switch key {
	case "target", "sources", "range", "start", "end", "points", "cf":
		return true
	}
	return false
}

func copyResponse(w http.ResponseWriter, resp *http.Response) {
	if resp.StatusCode == http.StatusNotModified {
		copyValidators(w, resp)
		w.Header().Set("Cache-Control", "private, no-cache")
		w.WriteHeader(http.StatusNotModified)
		return
	}
	if resp.StatusCode == http.StatusServiceUnavailable && resp.Header.Get("Retry-After") == "1" {
		w.Header().Set("Retry-After", "1")
		fail(w, http.StatusServiceUnavailable)
		return
	}
	if resp.StatusCode >= 500 {
		fail(w, http.StatusBadGateway)
		return
	}
	// Buffer with a strict bound so an oversized upstream body can never be
	// silently truncated into a valid-looking response.
	body, err := io.ReadAll(io.LimitReader(resp.Body, maxResponseLen+1))
	if err != nil || len(body) > maxResponseLen {
		fail(w, http.StatusBadGateway)
		return
	}
	if resp.StatusCode < 200 || resp.StatusCode > 299 { // reader's client errors are safe, but not cacheable.
		w.Header().Set("Content-Type", "application/json")
		w.Header().Set("Cache-Control", noStore)
		w.WriteHeader(resp.StatusCode)
		_, _ = w.Write(body)
		return
	}
	copyValidators(w, resp)
	w.Header().Set("Content-Type", "application/json")
	w.Header().Set("X-Content-Type-Options", "nosniff")
	w.Header().Set("Cache-Control", "private, no-cache")
	w.WriteHeader(resp.StatusCode)
	_, _ = w.Write(body)
}

func copyValidators(w http.ResponseWriter, resp *http.Response) {
	for _, h := range []string{"ETag", "Last-Modified"} {
		if v := resp.Header.Get(h); v != "" {
			w.Header().Set(h, v)
		}
	}
}

func fail(w http.ResponseWriter, status int) {
	code := "upstream_unavailable"
	switch status {
	case http.StatusBadRequest:
		code = "invalid_request"
	case http.StatusNotFound:
		code = "not_found"
	case http.StatusMethodNotAllowed:
		code = "method_not_allowed"
	}
	w.Header().Set("Cache-Control", noStore)
	w.Header().Set("Content-Type", "application/json")
	w.Header().Set("X-Content-Type-Options", "nosniff")
	w.WriteHeader(status)
	_, _ = io.WriteString(w, `{"error":"`+code+`"}`)
}
