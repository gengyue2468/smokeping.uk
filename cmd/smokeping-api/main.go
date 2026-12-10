package main

import (
	"context"
	"errors"
	"flag"
	"log"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	"github.com/gengyue2468/smokeping.uk/internal/api"
)

func main() {
	listen := flag.String("listen", "127.0.0.1:9108", "listen address")
	upstream := flag.String("upstream", "http://127.0.0.1:9109", "fixed reader upstream URL")
	corsOrigins := flag.String("cors-origins", os.Getenv("SMOKEPING_CORS_ORIGINS"), "comma-separated allowed browser origins (default SMOKEPING_CORS_ORIGINS)")
	flag.Parse()
	h, err := api.New(*upstream)
	if err != nil {
		log.Fatal(err)
	}
	origins, err := api.ParseAllowedOrigins(*corsOrigins)
	if err != nil {
		log.Fatalf("invalid CORS origins: %v", err)
	}
	h = api.WithCORS(h, origins)
	s := &http.Server{
		Addr:              *listen,
		Handler:           h,
		ReadHeaderTimeout: 5 * time.Second,
		ReadTimeout:       15 * time.Second,
		WriteTimeout:      30 * time.Second,
		IdleTimeout:       60 * time.Second,
		MaxHeaderBytes:    16 << 10,
	}
	errCh := make(chan error, 1)
	go func() { errCh <- s.ListenAndServe() }()
	stop := make(chan os.Signal, 1)
	signal.Notify(stop, syscall.SIGINT, syscall.SIGTERM)
	defer signal.Stop(stop)
	select {
	case sig := <-stop:
		log.Printf("received %s; shutting down", sig)
		ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
		defer cancel()
		if err := s.Shutdown(ctx); err != nil {
			log.Fatalf("shutdown: %v", err)
		}
		if err := <-errCh; err != nil && !errors.Is(err, http.ErrServerClosed) {
			log.Printf("server: %v", err)
		}
	case err := <-errCh:
		if err != nil && !errors.Is(err, http.ErrServerClosed) {
			log.Fatalf("server: %v", err)
		}
	}
}
