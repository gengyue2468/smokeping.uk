package reader

import (
	"container/list"
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"io"
	"math"
	"net/url"
	"os"
	"path/filepath"
	"regexp"
	"sort"
	"strconv"
	"strings"
	"sync"
	"syscall"
	"time"
)

type requestError struct {
	status int
	code   string
}

func (e requestError) Error() string { return e.code }

type cacheEntry struct {
	key   string
	body  []byte
	etag  string
	until time.Time
}
type queryFlight struct {
	done    chan struct{}
	cancel  context.CancelFunc
	waiters int
	body    []byte
	tag     string
	err     error
}

type reader struct {
	config, data     string
	root, generation string
	syncManifest     string
	rrd              rrdReader
	now              func() time.Time
	mu               sync.RWMutex
	manifest         *Manifest
	byID             map[string]*Node
	manifestUntil    time.Time
	fingerprint      [32]byte
	cache            map[string]*list.Element
	lru              *list.List
	bytes            int
	ctx              context.Context
	flights          map[string]*queryFlight
	flightSlots      chan struct{}
}

var generationLink = regexp.MustCompile(`^generations/[0-9a-f]{32}$`)

// Open without following symlinks or blocking on a FIFO, then verify the lock
// really is a regular file. The same check is used on startup and each request.
func acquireReaderLock(root string, nonblock bool) (func(), error) {
	path := filepath.Join(root, ".reader-readers.lock")
	f, err := os.OpenFile(path, os.O_RDONLY|syscall.O_NOFOLLOW|syscall.O_NONBLOCK, 0)
	if err != nil {
		return nil, fmt.Errorf("reader lock %s: %w", path, err)
	}
	info, err := f.Stat()
	if err != nil || !info.Mode().IsRegular() {
		_ = f.Close()
		return nil, fmt.Errorf("reader lock %s is not a regular file or cannot be inspected", path)
	}
	mode := syscall.LOCK_SH
	if nonblock {
		mode |= syscall.LOCK_NB
	}
	if err = syscall.Flock(int(f.Fd()), mode); err != nil {
		_ = f.Close()
		return nil, fmt.Errorf("reader lock %s: %w", path, err)
	}
	return func() { _ = syscall.Flock(int(f.Fd()), syscall.LOCK_UN); _ = f.Close() }, nil
}

// The lock is shared with cooperating generation garbage collectors, not publishers.
func (e *reader) pinGeneration() (func(), error) {
	if e.root == "" {
		return func() {}, nil
	}
	release, err := acquireReaderLock(e.root, false)
	if err != nil {
		return nil, err
	}
	link, err := os.Readlink(filepath.Join(e.root, "current"))
	if err != nil || !generationLink.MatchString(link) {
		release()
		return nil, fmt.Errorf("invalid current generation")
	}
	gen := filepath.Join(e.root, link)
	info, err := os.Lstat(gen)
	if err != nil || !info.IsDir() {
		release()
		return nil, fmt.Errorf("invalid generation directory")
	}
	if gen != e.generation {
		e.generation = gen
		e.config = filepath.Join(gen, "config")
		e.data = filepath.Join(gen, "data")
		e.syncManifest = filepath.Join(e.data, "sync-manifest.json")
		e.manifest = nil
		e.byID = nil
		e.fingerprint = [32]byte{}
		e.cache = map[string]*list.Element{}
		e.lru.Init()
		e.bytes = 0
	}
	return release, nil
}

func newReader(config, data string, rrd rrdReader) (*reader, error) {
	p, e := filepath.Abs(data)
	if e != nil {
		return nil, e
	}
	p, e = filepath.EvalSymlinks(p)
	if e != nil {
		return nil, e
	}
	return &reader{config: config, data: p, syncManifest: filepath.Join(p, "sync-manifest.json"), rrd: rrd, now: time.Now, cache: map[string]*list.Element{}, lru: list.New()}, nil
}

func (e *reader) syncStatus() (any, error) {
	f, err := os.Open(e.syncManifest)
	if err != nil {
		return nil, err
	}
	defer f.Close()
	b, err := io.ReadAll(io.LimitReader(f, 65537))
	if err != nil || len(b) > 65536 {
		return nil, fmt.Errorf("invalid sync manifest")
	}
	var metadata map[string]json.RawMessage
	if json.Unmarshal(b, &metadata) != nil || metadata == nil {
		return nil, fmt.Errorf("invalid sync manifest")
	}
	var version int
	var completedAt int64
	if json.Unmarshal(metadata["version"], &version) != nil || version != 1 || json.Unmarshal(metadata["completedAt"], &completedAt) != nil || completedAt <= 0 || completedAt > 9007199254740991 {
		return nil, fmt.Errorf("invalid sync manifest")
	}
	result := M{"version": version, "completedAt": completedAt}
	if e.generation != "" {
		result["generation"] = filepath.Base(e.generation)
	}
	return result, nil
}
func (e *reader) configuration() error {
	now := e.now()
	if e.manifest != nil && (e.root != "" || now.Before(e.manifestUntil)) {
		return nil
	}
	m, err := parseConfig(e.config)
	if err != nil {
		return err
	}
	byID := make(map[string]*Node, len(m.Targets))
	for i := range m.Targets {
		if n := &m.Targets[i]; n.Host != nil {
			byID[n.ID] = n
		}
	}
	b, err := json.Marshal(m)
	if err != nil {
		return err
	}
	hash := sha256.Sum256(b)
	if hash != e.fingerprint {
		e.cache = map[string]*list.Element{}
		e.lru.Init()
		e.bytes = 0
	}
	e.manifest = m
	e.byID = byID
	e.fingerprint = hash
	e.manifestUntil = now.Add(30 * time.Second)
	return nil
}
func (e *reader) path(target, source string) (*Node, string, error) {
	if !targetRE.MatchString(target) || !sourceRE.MatchString(source) {
		return nil, "", requestError{400, "invalid_selection"}
	}
	node := e.byID[target]
	if node == nil {
		return nil, "", requestError{404, "series_not_found"}
	}
	found := false
	for _, s := range node.Sources {
		if s == source {
			found = true
		}
	}
	if !found {
		return nil, "", requestError{404, "series_not_found"}
	}
	parts := strings.Split(target, ".")
	suffix := ""
	if source != "master" {
		suffix = "~" + source
	}
	parts[len(parts)-1] += suffix + ".rrd"
	resolved, err := resolveNonStrict(e.data, parts)
	if err != nil {
		return nil, "", err
	}
	rel, err := filepath.Rel(e.data, resolved)
	if err != nil || rel == ".." || strings.HasPrefix(rel, ".."+string(os.PathSeparator)) {
		return nil, "", requestError{404, "series_not_found"}
	}
	return node, resolved, nil
}

// Match pathlib.Path.resolve(strict=False), including dangling symlink targets.
func resolveNonStrict(base string, parts []string) (string, error) {
	resolved := base
	pending := append([]string(nil), parts...)
	links := 0
	for len(pending) > 0 {
		part := pending[0]
		pending = pending[1:]
		if part == "" || part == "." {
			continue
		}
		if part == ".." {
			resolved = filepath.Dir(resolved)
			continue
		}
		next := filepath.Join(resolved, part)
		info, err := os.Lstat(next)
		if err != nil {
			if os.IsNotExist(err) {
				resolved = next
				continue
			}
			return "", err
		}
		if info.Mode()&os.ModeSymlink == 0 {
			resolved = next
			continue
		}
		links++
		if links > 40 {
			return "", fmt.Errorf("too many symlinks")
		}
		link, err := os.Readlink(next)
		if err != nil {
			return "", err
		}
		if filepath.IsAbs(link) {
			resolved = string(os.PathSeparator)
		}
		pending = append(strings.Split(link, string(os.PathSeparator)), pending...)
	}
	return resolved, nil
}
func value(v float64, scale float64) any {
	if !valid(v) {
		return nil
	}
	return v * scale
}
func get(ds map[string]float64, key string, scale float64) any {
	v, ok := ds[key]
	if !ok {
		return nil
	}
	return value(v, scale)
}
func (e *reader) latest(n *Node, source string) (M, error) {
	_, p, err := e.path(n.ID, source)
	out := M{"target": n.ID, "source": source, "updatedAt": nil, "medianMs": nil, "lossPercent": nil, "uptimeSeconds": nil, "pingsMs": make([]any, n.Pings), "stale": true, "available": false}
	if err != nil {
		return nil, err
	}
	// Refuse FIFOs, devices, and other non-regular entries: librrd could block
	// while this request holds the reader lock.
	if st, err := os.Stat(p); err != nil || !st.Mode().IsRegular() {
		return out, nil
	}
	stamp, ds, err := e.rrd.Last(p)
	if err != nil {
		return out, nil
	}
	out["updatedAt"] = stamp
	out["available"] = true
	out["stale"] = e.now().Unix()-stamp > n.Step*3
	out["medianMs"] = get(ds, "median", 1000)
	if v := get(ds, "loss", 100/float64(n.Pings)); v != nil {
		out["lossPercent"] = math.Min(100, v.(float64))
	}
	out["uptimeSeconds"] = get(ds, "uptime", 1)
	pings := out["pingsMs"].([]any)
	for i := range pings {
		pings[i] = get(ds, fmt.Sprintf("ping%d", i+1), 1000)
	}
	return out, nil
}
func (e *reader) summary() (M, error) {
	samples := []M{}
	for i := range e.manifest.Targets {
		if e.ctx != nil {
			if err := e.ctx.Err(); err != nil {
				return nil, err
			}
		}
		n := &e.manifest.Targets[i]
		for _, s := range n.Sources {
			sample, err := e.latest(n, s)
			if err != nil {
				return nil, err
			}
			samples = append(samples, sample)
		}
	}
	charts := map[string][]M{}
	for _, c := range e.manifest.Presentation.Charts {
		rank := []M{}
		for _, s := range samples {
			if !s["available"].(bool) || s["stale"].(bool) {
				continue
			}
			var v any
			switch c.Metric {
			case "loss":
				v = s["lossPercent"]
			case "median":
				v = s["medianMs"]
			default:
				ps := []float64{}
				for _, p := range s["pingsMs"].([]any) {
					if p != nil {
						ps = append(ps, p.(float64))
					}
				}
				if len(ps) > 0 {
					if c.Metric == "max" {
						mx := ps[0]
						for _, p := range ps {
							mx = math.Max(mx, p)
						}
						v = mx
					} else {
						avg := 0.0
						for _, p := range ps {
							avg += p
						}
						avg /= float64(len(ps))
						sum := 0.0
						for _, p := range ps {
							sum += (p - avg) * (p - avg)
						}
						v = math.Sqrt(sum / float64(len(ps)))
					}
				}
			}
			if v != nil {
				rank = append(rank, M{"target": s["target"], "source": s["source"], "value": v})
			}
		}
		sort.Slice(rank, func(i, j int) bool {
			a, b := rank[i], rank[j]
			if a["value"].(float64) != b["value"].(float64) {
				return a["value"].(float64) > b["value"].(float64)
			}
			if a["target"] != b["target"] {
				return a["target"].(string) < b["target"].(string)
			}
			return a["source"].(string) < b["source"].(string)
		})
		if len(rank) > c.Limit {
			rank = rank[:c.Limit]
		}
		charts[c.ID] = rank
	}
	return M{"version": 1, "generatedAt": e.now().Unix(), "samples": samples, "charts": charts}, nil
}
func integer(s string, lo, hi int64) (int64, error) {
	if len(s) < 1 || len(s) > 12 {
		return 0, requestError{400, "invalid_parameter"}
	}
	for _, c := range s {
		if c < '0' || c > '9' {
			return 0, requestError{400, "invalid_parameter"}
		}
	}
	n, err := strconv.ParseInt(s, 10, 64)
	if err != nil || n < lo || n > hi {
		return 0, requestError{400, "invalid_parameter"}
	}
	return n, nil
}
func param(q url.Values, k, def string) string {
	if q.Has(k) {
		return q.Get(k)
	}
	return def
}
func (e *reader) respond(uri string) ([]byte, string, error) {
	return e.respondContext(context.Background(), uri)
}

func (e *reader) respondContext(ctx context.Context, uri string) ([]byte, string, error) {
	if err := ctx.Err(); err != nil {
		return nil, "", err
	}
	if len(uri) > 2048 {
		return nil, "", requestError{414, "uri_too_long"}
	}
	u, err := url.ParseRequestURI(uri)
	if err != nil {
		return nil, "", requestError{400, "invalid_parameter"}
	}
	q, err := url.ParseQuery(u.RawQuery)
	if err != nil {
		return nil, "", requestError{400, "invalid_parameter"}
	}
	fields := 0
	for _, v := range q {
		fields += len(v)
	}
	if fields > 10 {
		return nil, "", requestError{400, "invalid_parameter"}
	}
	allowed := map[string]bool{}
	switch u.Path {
	case "/v1/targets", "/v1/summary", "/v1/sync":
	case "/v1/history":
		for _, k := range []string{"target", "sources", "range", "start", "end", "points", "cf"} {
			allowed[k] = true
		}
	default:
		return nil, "", requestError{404, "not_found"}
	}
	for k, v := range q {
		if len(v) != 1 {
			return nil, "", requestError{400, "duplicate_parameter"}
		}
		if !allowed[k] {
			return nil, "", requestError{400, "unknown_parameter"}
		}
	}
	e.mu.Lock()
	release, err := e.pinGeneration()
	if err != nil {
		e.mu.Unlock()
		return nil, "", err
	}
	if u.Path != "/v1/sync" {
		if err = e.configuration(); err != nil {
			e.mu.Unlock()
			release()
			return nil, "", err
		}
	}
	key := u.Path + "?" + q.Encode()
	if el := e.cache[key]; el != nil && u.Path != "/v1/sync" {
		v := el.Value.(*cacheEntry)
		if v.until.IsZero() || e.now().Before(v.until) {
			e.lru.MoveToBack(el)
			body, etag := v.body, v.etag
			e.mu.Unlock()
			release()
			return body, etag, nil
		}
	}
	generation := e.generation
	fingerprint := e.fingerprint
	started := e.now()
	view := &reader{config: e.config, data: e.data, generation: generation, syncManifest: e.syncManifest, rrd: e.rrd, now: func() time.Time { return started }, manifest: e.manifest, byID: e.byID, ctx: ctx}
	if e.root != "" && (u.Path == "/v1/history" || u.Path == "/v1/summary") {
		flightKey := ""
		if u.Path == "/v1/summary" {
			flightKey = generation + "\x00" + hex.EncodeToString(fingerprint[:]) + "\x00" + key
		} else {
			step := view.manifest.Step
			if node := view.byID[q.Get("target")]; node != nil && node.Step > 0 {
				step = node.Step
			}
			if step > 0 {
				flightKey = generation + "\x00" + hex.EncodeToString(fingerprint[:]) + "\x00" + key + "\x00" + strconv.FormatInt(started.Unix()/step, 10)
			}
		}
		if flightKey != "" {
			if flight := e.flights[flightKey]; flight != nil {
				flight.waiters++
				e.mu.Unlock()
				release()
				return e.waitFlight(ctx, flightKey, flight)
			}
			if e.flightSlots == nil {
				e.flightSlots = make(chan struct{}, 4)
			}
			select {
			case e.flightSlots <- struct{}{}:
			default:
				e.mu.Unlock()
				release()
				return nil, "", requestError{503, "reader_busy"}
			}
			workCtx, cancel := context.WithCancel(context.Background())
			view.ctx = workCtx
			flight := &queryFlight{done: make(chan struct{}), cancel: cancel, waiters: 1}
			if e.flights == nil {
				e.flights = map[string]*queryFlight{}
			}
			e.flights[flightKey] = flight
			e.mu.Unlock()
			go func() {
				body, tag, err := e.compute(view, key, u.Path, q, fingerprint, release)
				<-e.flightSlots
				e.mu.Lock()
				flight.body, flight.tag, flight.err = body, tag, err
				if e.flights[flightKey] == flight {
					delete(e.flights, flightKey)
				}
				close(flight.done)
				e.mu.Unlock()
				cancel()
			}()
			return e.waitFlight(ctx, flightKey, flight)
		}
	}
	if u.Path == "/v1/history" || u.Path == "/v1/summary" {
		if e.flightSlots == nil {
			e.flightSlots = make(chan struct{}, 4)
		}
		select {
		case e.flightSlots <- struct{}{}:
		default:
			e.mu.Unlock()
			release()
			return nil, "", requestError{503, "reader_busy"}
		}
		e.mu.Unlock()
		defer func() { <-e.flightSlots }()
		return e.compute(view, key, u.Path, q, fingerprint, release)
	}
	e.mu.Unlock()
	return e.compute(view, key, u.Path, q, fingerprint, release)
}

func (e *reader) waitFlight(ctx context.Context, key string, flight *queryFlight) ([]byte, string, error) {
	select {
	case <-ctx.Done():
		e.mu.Lock()
		flight.waiters--
		if flight.waiters == 0 {
			if e.flights[key] == flight {
				delete(e.flights, key)
			}
			flight.cancel()
		}
		e.mu.Unlock()
		return nil, "", ctx.Err()
	case <-flight.done:
		if err := ctx.Err(); err != nil {
			return nil, "", err
		}
		return flight.body, flight.tag, flight.err
	}
}

func (e *reader) compute(view *reader, key, path string, q url.Values, fingerprint [32]byte, release func()) ([]byte, string, error) {
	ctx := view.ctx
	generation := view.generation
	started := view.now()

	// The copied view holds immutable configuration and a pinned generation.
	// GC is excluded until release, without holding the shared state mutex.
	var result any
	var err error
	switch path {
	case "/v1/targets":
		result = view.manifest
	case "/v1/summary":
		result, err = view.summary()
	case "/v1/history":
		result, err = view.history(q)
	case "/v1/sync":
		result, err = view.syncStatus()
	}
	if err != nil {
		release()
		return nil, "", err
	}
	if err = ctx.Err(); err != nil {
		release()
		return nil, "", err
	}
	body, err := json.Marshal(result)
	if err != nil {
		release()
		return nil, "", err
	}
	if err = ctx.Err(); err != nil {
		release()
		return nil, "", err
	}
	if len(body) > 4*1024*1024 {
		release()
		if path == "/v1/history" {
			return nil, "", requestError{400, "resource_limit"}
		}
		return nil, "", fmt.Errorf("response too large")
	}
	h := sha256.New()
	_, _ = h.Write([]byte(generation))
	_, _ = h.Write([]byte{0})
	_, _ = h.Write([]byte(key))
	_, _ = h.Write([]byte{0})
	_, _ = h.Write(body)
	tag := "\"" + hex.EncodeToString(h.Sum(nil)) + "\""
	e.mu.Lock()
	// Another request may have switched generations while we were computing;
	// in that case the cache was cleared and this result must not be reused.
	if ctx.Err() == nil && path != "/v1/sync" && e.generation == generation && e.fingerprint == fingerprint {
		if el := e.cache[key]; el != nil {
			e.bytes -= len(el.Value.(*cacheEntry).body)
			e.lru.Remove(el)
			delete(e.cache, key)
		}
		for e.lru.Len() > 0 && (e.lru.Len() >= 64 || e.bytes+len(body) > 16*1024*1024) {
			el := e.lru.Front()
			v := el.Value.(*cacheEntry)
			e.bytes -= len(v.body)
			delete(e.cache, v.key)
			e.lru.Remove(el)
		}
		until := started.Add(30 * time.Second)
		if path == "/v1/targets" && e.root != "" {
			until = time.Time{}
		}
		if path == "/v1/summary" {
			for _, sample := range result.(M)["samples"].([]M) {
				stamp, ok := sample["updatedAt"].(int64)
				if !ok || sample["stale"].(bool) {
					continue
				}
				node := view.byID[sample["target"].(string)]
				if node == nil {
					continue
				}
				boundary := time.Unix(stamp+3*node.Step+1, 0)
				if boundary.After(started) && boundary.Before(until) {
					until = boundary
				}
			}
		}
		if path == "/v1/history" && !q.Has("end") {
			if node := view.byID[q.Get("target")]; node != nil {
				step := node.Step
				if step <= 0 {
					step = view.manifest.Step
				}
				if step > 0 {
					boundary := time.Unix((view.now().Unix()/step+1)*step, 0)
					if boundary.Before(until) {
						until = boundary
					}
				}
			}
		}
		e.cache[key] = e.lru.PushBack(&cacheEntry{key, body, tag, until})
		e.bytes += len(body)
	}
	e.mu.Unlock()
	release()
	return body, tag, nil
}
