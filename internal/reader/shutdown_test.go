package reader

import (
	"bufio"
	"context"
	"fmt"
	"io"
	"net"
	"net/http"
	"os"
	"os/exec"
	"os/signal"
	"strings"
	"syscall"
	"testing"
	"time"
)

// The helper runs the production serve function in a separate process, so
// the test can deliver a real SIGTERM while its HTTP handler is blocked.
func TestSignalHelper(t *testing.T) {
	if os.Getenv("SMOKEPING_TEST_SIGNAL_HELPER") != "1" {
		return
	}
	l, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatal(err)
	}
	ctx, stop := signal.NotifyContext(context.Background(), syscall.SIGTERM)
	defer stop()
	srv := &http.Server{Handler: http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		fmt.Fprintln(os.Stdout, "started")
		_, _ = bufio.NewReader(os.Stdin).ReadString('\n')
		_, _ = io.WriteString(w, "finished")
	})}
	fmt.Fprintln(os.Stdout, l.Addr().String())
	if err := serve(ctx, srv, l); err != nil {
		t.Fatal(err)
	}
}

func TestSignalWaitsForActiveRequest(t *testing.T) {
	cmd := exec.Command(os.Args[0], "-test.run=^TestSignalHelper$")
	cmd.Env = append(os.Environ(), "SMOKEPING_TEST_SIGNAL_HELPER=1", "GORACE=atexit_sleep_ms=0")
	stdout, err := cmd.StdoutPipe()
	if err != nil {
		t.Fatal(err)
	}
	stdin, err := cmd.StdinPipe()
	if err != nil {
		t.Fatal(err)
	}
	var stderr strings.Builder
	cmd.Stderr = &stderr
	if err := cmd.Start(); err != nil {
		t.Fatal(err)
	}
	done := make(chan error, 1)
	go func() { done <- cmd.Wait() }()
	t.Cleanup(func() { _ = stdin.Close(); _ = cmd.Process.Kill() })
	scanner := bufio.NewScanner(stdout)
	if !scanner.Scan() {
		t.Fatalf("helper address: %v", scanner.Err())
	}
	addr := scanner.Text()
	response := make(chan error, 1)
	go func() {
		client := http.Client{Timeout: 5 * time.Second}
		resp, err := client.Get("http://" + addr + "/")
		if err == nil {
			var body []byte
			body, err = io.ReadAll(resp.Body)
			_ = resp.Body.Close()
			if err == nil && (resp.StatusCode != 200 || string(body) != "finished") {
				err = fmt.Errorf("unexpected response %d %q", resp.StatusCode, body)
			}
		}
		response <- err
	}()
	if !scanner.Scan() || scanner.Text() != "started" {
		t.Fatal("request did not enter handler")
	}
	if err := cmd.Process.Signal(syscall.SIGTERM); err != nil {
		t.Fatal(err)
	}
	// Wait for shutdown to close the listener before checking that the process
	// remains alive. This also verifies that the signal was actually handled.
	closed := false
	for i := 0; i < 100; i++ {
		conn, err := net.DialTimeout("tcp", addr, 50*time.Millisecond)
		if err != nil {
			closed = true
			break
		}
		_ = conn.Close()
		time.Sleep(10 * time.Millisecond)
	}
	if !closed {
		t.Fatal("listener did not close after SIGTERM")
	}
	select {
	case err := <-done:
		t.Fatalf("exited with request active: %v", err)
	case <-time.After(250 * time.Millisecond):
	}
	if _, err := io.WriteString(stdin, "release\n"); err != nil {
		t.Fatal(err)
	}
	select {
	case err := <-response:
		if err != nil {
			t.Fatal(err)
		}
	case <-time.After(5 * time.Second):
		t.Fatal("response timed out")
	}
	select {
	case err := <-done:
		if err != nil {
			t.Fatalf("shutdown: %v: %s", err, stderr.String())
		}
	case <-time.After(5 * time.Second):
		t.Fatal("process did not exit")
	}
}
