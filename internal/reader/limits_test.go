package reader

import (
	"errors"
	"net/url"
	"strconv"
	"strings"
	"testing"
	"time"
)

func TestHistoryRejectsOversizedOutputBeforeFetch(t *testing.T) {
	const sources = 32
	node := &Node{ID: "t", Host: strptr("example.test"), Step: 300, Pings: 100}
	selected := make([]string, sources)
	for i := range selected {
		selected[i] = "s" + strconv.Itoa(i)
		node.Sources = append(node.Sources, selected[i])
	}
	m := &Manifest{
		Step:     300,
		Pings:    100,
		Archives: []Archive{{CF: "AVERAGE", Steps: 6, Rows: 100000}},
		Targets:  []Node{*node},
	}
	e := &reader{
		data:     t.TempDir(),
		manifest: m,
		byID:     map[string]*Node{"t": node},
		now:      func() time.Time { return time.Unix(1_700_000_000, 0) },
	}
	q := url.Values{
		"target":  {"t"},
		"sources": {strings.Join(selected, ",")},
		"range":   {"10d"},
		"points":  {"600"},
	}
	_, err := e.history(q)
	var re requestError
	if !errors.As(err, &re) || re.status != 400 || re.code != "resource_limit" {
		t.Fatalf("history error = %v, want 400 resource_limit", err)
	}
}

func FuzzInteger(f *testing.F) {
	for _, s := range []string{"", "0", "1", "12", "999999999999", "1000000000000", "-1", "abc"} {
		f.Add(s)
	}
	f.Fuzz(func(t *testing.T, s string) {
		n, err := integer(s, 1, 100)
		if err == nil && (n < 1 || n > 100) {
			t.Fatalf("integer(%q) = %d, out of range", s, n)
		}
	})
}
