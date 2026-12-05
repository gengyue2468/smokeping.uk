package syncer

import (
	"archive/tar"
	"bufio"
	"bytes"
	"fmt"
	"io"
	"os"
	"os/exec"
	"path/filepath"
	"syscall"
	"testing"
)

func TestLockProcess(t *testing.T) {
	path := os.Getenv("SYNC_TEST_LOCK_FILE")
	if path == "" {
		return
	}
	f, err := os.OpenFile(path, os.O_RDWR, 0)
	if err != nil {
		os.Exit(2)
	}
	lock := syscall.Flock_t{Type: syscall.F_WRLCK, Whence: 0}
	if syscall.FcntlFlock(f.Fd(), syscall.F_SETLK, &lock) != nil {
		os.Exit(3)
	}
	fmt.Fprintln(os.Stdout, "ready")
	_, _ = io.ReadAll(os.Stdin)
	f.Close()
	os.Exit(0)
}

func TestRecordLockConflict(t *testing.T) {
	_, d := fixture(t)
	path := filepath.Join(d, "group/target~node.rrd")
	exe, err := os.Executable()
	if err != nil {
		t.Fatal(err)
	}
	cmd := exec.Command(exe, "-test.run=^TestLockProcess$")
	cmd.Env = append(os.Environ(), "SYNC_TEST_LOCK_FILE="+path)
	in, err := cmd.StdinPipe()
	if err != nil {
		t.Fatal(err)
	}
	out, err := cmd.StdoutPipe()
	if err != nil {
		t.Fatal(err)
	}
	if err = cmd.Start(); err != nil {
		t.Fatal(err)
	}
	defer func() { in.Close(); cmd.Wait() }()
	line, err := bufio.NewReader(out).ReadString('\n')
	if err != nil || line != "ready\n" {
		t.Fatalf("lock helper: %q %v", line, err)
	}
	f, err := os.Open(path)
	if err != nil {
		t.Fatal(err)
	}
	defer f.Close()
	emit := func() error {
		var buf bytes.Buffer
		tw := tar.NewWriter(&buf)
		if err := emitRRD(tw, f, "group/target~node.rrd", "\x00"); err != nil {
			return err
		}
		return tw.Close()
	}
	if err = emit(); err == nil {
		t.Fatal("writer lock ignored")
	}
	if err = in.Close(); err != nil {
		t.Fatal(err)
	}
	if err = cmd.Wait(); err != nil {
		t.Fatal(err)
	}
	if err = emit(); err != nil {
		t.Fatal(err)
	}
}
