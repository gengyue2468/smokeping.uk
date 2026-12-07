package reader

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"math"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"
)

type fixedFetchRRD struct {
	first  int64
	step   int64
	names  []string
	values [][]float64
}

func (*fixedFetchRRD) Last(string) (int64, map[string]float64, error) {
	return fixedTime, map[string]float64{}, nil
}

func (r *fixedFetchRRD) Fetch(string, string, int64, int64, int64) (int64, int64, []string, [][]float64, error) {
	return r.first, r.step, r.names, r.values, nil
}

func TestSummaryCoalescesInSnapshotMode(t *testing.T) {
	e, _ := generationFixture(t)
	r := &stalledRRD{started: make(chan struct{}, 4), release: make(chan struct{})}
	e.rrd = r

	ctx1, cancel1 := context.WithCancel(context.Background())
	first := make(chan error, 1)
	go func() {
		_, _, err := e.respondContext(ctx1, "/v1/summary")
		first <- err
	}()
	<-r.started

	second := make(chan error, 1)
	go func() {
		_, _, err := e.respondContext(context.Background(), "/v1/summary")
		second <- err
	}()

	joined := false
	for i := 0; i < 500; i++ {
		e.mu.Lock()
		for _, flight := range e.flights {
			if flight.waiters == 2 {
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
		t.Fatal("second summary request did not join active flight")
	}

	cancel1()
	if err := <-first; err != context.Canceled {
		close(r.release)
		t.Fatalf("first cancel: %v", err)
	}

	close(r.release)
	if err := <-second; err != nil {
		t.Fatalf("second summary: %v", err)
	}
	if got := r.calls.Load(); got != 1 {
		t.Fatalf("expected 1 RRD Last call for coalesced summary, got %d", got)
	}
}

func TestTargetsCachePersistsWithinGenerationAndExpiresInDirectMode(t *testing.T) {
	// Snapshot mode: /v1/targets stays cached across >30s within the same generation.
	snap, _ := generationFixture(t)
	now := fixedTime
	snap.now = func() time.Time { return time.Unix(now, 0) }
	body1, tag1, err := snap.respond("/v1/targets")
	if err != nil {
		t.Fatal(err)
	}
	snap.mu.RLock()
	entry := snap.cache["/v1/targets?"].Value.(*cacheEntry)
	isZeroUntil := entry.until.IsZero()
	snap.mu.RUnlock()
	if !isZeroUntil {
		t.Fatalf("expected zero expiry for snapshot /v1/targets, got %v", entry.until)
	}

	now += 600
	body2, tag2, err := snap.respond("/v1/targets")
	if err != nil {
		t.Fatal(err)
	}
	if tag1 != tag2 || string(body1) != string(body2) {
		t.Fatal("expected identical cached /v1/targets response within same generation")
	}

	// Direct mode: /v1/targets still gets a 30s expiry.
	direct, _ := fixture(t)
	directNow := fixedTime
	direct.now = func() time.Time { return time.Unix(directNow, 0) }
	if _, _, err := direct.respond("/v1/targets"); err != nil {
		t.Fatal(err)
	}
	direct.mu.RLock()
	directEntry := direct.cache["/v1/targets?"].Value.(*cacheEntry)
	directUntil := directEntry.until
	direct.mu.RUnlock()
	if directUntil.IsZero() || directUntil.Sub(time.Unix(directNow, 0)) != 30*time.Second {
		t.Fatalf("expected 30s expiry for direct /v1/targets, got %v", directUntil)
	}
}

func TestStreamingHistoryDownsamplingCFs(t *testing.T) {
	e, root := fixture(t)
	db := "step = 300\npings = 2\nAVERAGE 0.5 1 2000\nMIN 0.5 1 2000\nMAX 0.5 1 2000\n"
	if err := os.WriteFile(filepath.Join(root, "config/Database"), []byte(db), 0644); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(root, "data/Group/Site.rrd"), nil, 0600); err != nil {
		t.Fatal(err)
	}

	const nativeStep int64 = 300
	end := fixedTime
	start := end - 200*nativeStep // 200 native rows -> points=100 gives factor=2 (output step=600s)

	rawValues := make([][]float64, 0, 202)
	rawValues = append(rawValues, []float64{0.999}) // stamp == start (ignored)
	for b := 0; b < 100; b++ {
		if b == 0 {
			rawValues = append(rawValues, []float64{0.010}, []float64{math.NaN()})
		} else {
			rawValues = append(rawValues, []float64{0.020}, []float64{0.060})
		}
	}
	rawValues = append(rawValues, []float64{0.999}) // stamp == end+300 (ignored)

	e.rrd = &fixedFetchRRD{
		first:  start - nativeStep,
		step:   nativeStep,
		names:  []string{"median"},
		values: rawValues,
	}

	cases := []struct {
		cf     string
		first  float64
		second float64
	}{
		{"AVERAGE", 10, 40},
		{"MIN", 10, 20},
		{"MAX", 10, 60},
	}

	for _, tc := range cases {
		uri := fmt.Sprintf(
			"/v1/history?target=Group.Site&sources=master&start=%d&end=%d&points=100&cf=%s",
			start, end, tc.cf,
		)
		body, _, err := e.respond(uri)
		if err != nil {
			t.Fatalf("%s: %v", tc.cf, err)
		}
		var payload struct {
			Series []struct {
				Start      int64   `json:"start"`
				Step       int64   `json:"step"`
				NativeStep int64   `json:"nativeStep"`
				Rows       [][]any `json:"rows"`
				Statistics struct {
					MedianMs struct {
						KnownPoints int     `json:"knownPoints"`
						Min         float64 `json:"min"`
						Max         float64 `json:"max"`
					} `json:"medianMs"`
				} `json:"statistics"`
			} `json:"series"`
		}
		if err := json.Unmarshal(body, &payload); err != nil {
			t.Fatalf("%s unmarshal: %v", tc.cf, err)
		}
		if len(payload.Series) != 1 {
			t.Fatalf("%s: expected 1 series, got %d", tc.cf, len(payload.Series))
		}
		s := payload.Series[0]
		if s.Step != 600 || s.NativeStep != 300 || s.Start != start {
			t.Fatalf("%s: unexpected timing start=%d step=%d native=%d", tc.cf, s.Start, s.Step, s.NativeStep)
		}
		if len(s.Rows) != 100 {
			t.Fatalf("%s: expected 100 rows, got %d", tc.cf, len(s.Rows))
		}
		got0, ok0 := s.Rows[0][0].(float64)
		got1, ok1 := s.Rows[1][0].(float64)
		if !ok0 || math.Abs(got0-tc.first) > 1e-6 || !ok1 || math.Abs(got1-tc.second) > 1e-6 {
			t.Fatalf("%s rows: got (%v, %v), want (%v, %v)", tc.cf, s.Rows[0][0], s.Rows[1][0], tc.first, tc.second)
		}
		if s.Statistics.MedianMs.KnownPoints != 100 {
			t.Fatalf("%s: expected 100 known points, got %d", tc.cf, s.Statistics.MedianMs.KnownPoints)
		}
	}
}

func TestStreamingETagMatchesSHA256(t *testing.T) {
	e, root := generationFixture(t)
	body, tag, err := e.respond("/v1/targets")
	if err != nil {
		t.Fatal(err)
	}
	gen := filepath.Join(root, "generations", strings.Repeat("a", 32))
	expectedInput := append([]byte(gen+"\x00/v1/targets?\x00"), body...)
	sum := sha256.Sum256(expectedInput)
	want := "\"" + hex.EncodeToString(sum[:]) + "\""
	if tag != want {
		t.Fatalf("etag mismatch: got %s, want %s", tag, want)
	}
}
