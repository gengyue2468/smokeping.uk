package reader

import (
	"context"
	"net"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"syscall"
	"testing"
	"time"
)

func TestRootLockStartupPreflight(t *testing.T) {
	binary := filepath.Join(t.TempDir(), "smokeping-reader")
	if out, err := exec.Command("go", "build", "-o", binary, "../../cmd/smokeping-reader").CombinedOutput(); err != nil {
		t.Fatalf("build: %v: %s", err, out)
	}
	listener, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatal(err)
	}
	defer listener.Close()
	root := t.TempDir()
	lock := filepath.Join(root, ".reader-readers.lock")
	run := func() string {
		t.Helper()
		ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
		defer cancel()
		cmd := exec.CommandContext(ctx, binary, "-root", root, "-listen", listener.Addr().String())
		cmd.Env = append(os.Environ(), "SMOKEPING_SYNC_MANIFEST=")
		out, err := cmd.CombinedOutput()
		if ctx.Err() != nil {
			t.Fatal("startup blocked")
		}
		if err == nil {
			t.Fatal("expected startup failure")
		}
		return string(out)
	}
	checkLockFailure := func() {
		t.Helper()
		out := run()
		if !strings.Contains(out, "root preflight failed") || !strings.Contains(out, ".reader-readers.lock") {
			t.Fatalf("expected lock diagnostic before bind: %s", out)
		}
	}
	checkLockFailure()
	if err = os.Mkdir(lock, 0700); err != nil {
		t.Fatal(err)
	}
	checkLockFailure()
	if err = os.Remove(lock); err != nil {
		t.Fatal(err)
	}
	if err = syscall.Mkfifo(lock, 0600); err != nil {
		t.Fatal(err)
	}
	checkLockFailure()
	if err = os.Remove(lock); err != nil {
		t.Fatal(err)
	}
	if err = os.Symlink("missing", lock); err != nil {
		t.Fatal(err)
	}
	checkLockFailure()
	if err = os.Remove(lock); err != nil {
		t.Fatal(err)
	}
	if err = os.WriteFile(lock, nil, 0600); err != nil {
		t.Fatal(err)
	}
	f, err := os.Open(lock)
	if err != nil {
		t.Fatal(err)
	}
	defer f.Close()
	if err = syscall.Flock(int(f.Fd()), syscall.LOCK_EX); err != nil {
		t.Fatal(err)
	}
	checkLockFailure()
	if err = syscall.Flock(int(f.Fd()), syscall.LOCK_UN); err != nil {
		t.Fatal(err)
	}
	if out := run(); !strings.Contains(out, "address already in use") {
		t.Fatalf("valid lock did not reach listener: %s", out)
	}
}
