package reader

import (
	"context"
	"encoding/json"
	"errors"
	"flag"
	"log"
	"net"
	"net/http"
	"os"
	"os/signal"
	"path/filepath"
	"strings"
	"sync"
	"syscall"
	"time"
)

func handler(e *reader) http.Handler {
	workers := make(chan struct{}, 4)
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Method == http.MethodGet && r.URL.Path == "/v1/summary" {
			select {
			case workers <- struct{}{}:
				defer func() { <-workers }()
			case <-r.Context().Done():
				return
			default:
				w.Header().Set("Cache-Control", "no-store")
				w.Header().Set("Retry-After", "1")
				http.Error(w, "reader busy", http.StatusServiceUnavailable)
				return
			}
		}
		if r.Method != "GET" {
			w.Header().Set("Allow", "GET")
			w.Header().Set("Cache-Control", "no-store")
			http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
			return
		}
		body, etag, err := e.respondContext(r.Context(), r.RequestURI)
		if r.Context().Err() != nil {
			return
		}
		status := 200
		if err != nil {
			status = 503
			code := "reader_unavailable"
			var re requestError
			if errors.As(err, &re) {
				status = re.status
				code = re.code
			} else {
				log.Print("SmokePing reader read failed")
			}
			if status == http.StatusServiceUnavailable {
				w.Header().Set("Retry-After", "1")
			}
			body, _ = json.Marshal(map[string]string{"error": code})
			w.Header().Set("Cache-Control", "no-store")
		} else {
			w.Header().Set("ETag", etag)
			w.Header().Set("Cache-Control", "private, no-cache")
			for _, tag := range strings.Split(r.Header.Get("If-None-Match"), ",") {
				tag = strings.TrimSpace(tag)
				tag = strings.TrimPrefix(tag, "W/")
				if tag == etag || tag == "*" {
					status = 304
					body = nil
					break
				}
			}
		}
		w.Header().Set("Content-Type", "application/json")
		w.Header().Set("X-Content-Type-Options", "nosniff")
		w.WriteHeader(status)
		if status != 304 {
			_, _ = w.Write(body)
		}
	})
}

// Limit accepted connections, including idle clients, independently of request serialization.
type limitedListener struct {
	net.Listener
	slots chan struct{}
	done  chan struct{}
	once  sync.Once
}
type limitedConn struct {
	net.Conn
	release func()
	once    sync.Once
}

func (c *limitedConn) Close() error { err := c.Conn.Close(); c.once.Do(c.release); return err }
func (l *limitedListener) Accept() (net.Conn, error) {
	select {
	case l.slots <- struct{}{}:
	case <-l.done:
		return nil, net.ErrClosed
	}
	c, err := l.Listener.Accept()
	if err != nil {
		<-l.slots
		return nil, err
	}
	return &limitedConn{Conn: c, release: func() { <-l.slots }}, nil
}
func (l *limitedListener) Close() error {
	l.once.Do(func() { close(l.done) })
	return l.Listener.Close()
}
func env(k, def string) string {
	if v := os.Getenv(k); v != "" {
		return v
	}
	return def
}

func serve(ctx context.Context, srv *http.Server, listener net.Listener) error {
	served := make(chan error, 1)
	go func() { served <- srv.Serve(listener) }()
	select {
	case err := <-served:
		if errors.Is(err, http.ErrServerClosed) {
			return nil
		}
		return err
	case <-ctx.Done():
		shutdown, cancel := context.WithTimeout(context.Background(), 30*time.Second)
		defer cancel()
		err := srv.Shutdown(shutdown)
		if err != nil {
			_ = srv.Close()
		}
		serveErr := <-served
		if err != nil {
			return err
		}
		if !errors.Is(serveErr, http.ErrServerClosed) {
			return serveErr
		}
		return nil
	}
}

// Run starts the reader or validates a snapshot, according to the command-line flags.
func Run() {
	addr := flag.String("listen", "127.0.0.1:9109", "listen address")
	config := flag.String("config", env("SMOKEPING_CONFIG", "/config"), "public SmokePing config directory")
	data := flag.String("data", env("SMOKEPING_DATA", "/data"), "RRD data directory")
	root := flag.String("root", env("SMOKEPING_ROOT", ""), "sync output root containing current and generations")
	validate := flag.String("validate-snapshot", "", "validate a staged generation and exit without listening")
	syncManifest := flag.String("sync-manifest", env("SMOKEPING_SYNC_MANIFEST", ""), "public sync manifest JSON path (default: <data>/sync-manifest.json)")
	flag.Parse()
	if *validate != "" {
		if err := validateSnapshot(*validate); err != nil {
			log.Fatal(err)
		}
		return
	}
	if *root != "" && *syncManifest != "" {
		log.Fatal("-sync-manifest cannot be combined with -root")
	}
	dataPath := *data
	if *root != "" {
		dataPath = *root
	}
	e, err := newReader(*config, dataPath, nativeRRD{})
	if err != nil {
		log.Fatal(err)
	}
	if *syncManifest != "" {
		e.syncManifest = *syncManifest
	}
	if *root != "" {
		e.root, err = filepath.Abs(*root)
		if err == nil {
			e.root, err = filepath.EvalSymlinks(e.root)
		}
		if err != nil {
			log.Fatal(err)
		}
		release, err := acquireReaderLock(e.root, true)
		if err != nil {
			log.Fatalf("root preflight failed: %v", err)
		}
		release()
	}
	listener, err := net.Listen("tcp", *addr)
	if err != nil {
		log.Fatal(err)
	}
	l := &limitedListener{Listener: listener, slots: make(chan struct{}, 8), done: make(chan struct{})}
	srv := &http.Server{Handler: handler(e), ReadHeaderTimeout: 10 * time.Second, ReadTimeout: 10 * time.Second, WriteTimeout: 30 * time.Second, IdleTimeout: 10 * time.Second, MaxHeaderBytes: 8192}
	ctx, stop := signal.NotifyContext(context.Background(), syscall.SIGINT, syscall.SIGTERM)
	defer stop()
	if err = serve(ctx, srv, l); err != nil {
		log.Fatal(err)
	}
}
