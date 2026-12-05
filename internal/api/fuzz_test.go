package api

import (
	"net/http"
	"testing"
)

func FuzzValidRequest(f *testing.F) {
	for _, s := range []string{
		"/api/smokeping/targets",
		"/api/smokeping/summary",
		"/api/smokeping/sync",
		"/api/smokeping/history?target=a&sources=b,c&range=10h&points=200&cf=AVERAGE",
		"/api/smokeping/summary?x=1",
		"/nope",
	} {
		f.Add(s)
	}
	f.Fuzz(func(t *testing.T, path string) {
		req, err := http.NewRequest(http.MethodGet, "http://example.test"+path, nil)
		if err != nil {
			t.Skip()
		}
		// validRequest must never panic; its boolean result is what matters.
		_, _ = validRequest(req)
	})
}

func FuzzNewUpstream(f *testing.F) {
	for _, s := range []string{
		"", "http://127.0.0.1:9109", "https://reader.example/base",
		"relative", "http://user@example.test", "http://example.test/?q=1",
		"http://example.test/#frag",
	} {
		f.Add(s)
	}
	f.Fuzz(func(t *testing.T, raw string) {
		_, _ = New(raw)
	})
}
