package syncer

import (
	"archive/tar"
	"bytes"
	"os"
	"path/filepath"
	"strings"
	"syscall"
	"testing"
	"time"
)

func TestSourceProcess(t *testing.T) {
	if os.Getenv("SYNC_TEST_SOURCE") != "1" {
		return
	}
	if err := Run([]string{"source", "--config-dir", os.Getenv("SYNC_TEST_CONFIG"), "--data-dir", os.Getenv("SYNC_TEST_DATA")}, os.Stdin, os.Stdout); err != nil {
		os.Exit(1)
	}
	os.Exit(0)
}

func options(t *testing.T) (pullOptions, []string, string) {
	t.Helper()
	c, d := fixture(t)
	t.Setenv("SYNC_TEST_SOURCE", "1")
	t.Setenv("SYNC_TEST_CONFIG", c)
	t.Setenv("SYNC_TEST_DATA", d)
	root := t.TempDir()
	validator := filepath.Join(root, "validator")
	if err := os.WriteFile(validator, []byte("#!/bin/sh\nprintf '%s' '{\"version\":1,\"rrdFiles\":1,\"missing\":[]}'\n"), 0700); err != nil {
		t.Fatal(err)
	}
	exe, err := os.Executable()
	if err != nil {
		t.Fatal(err)
	}
	return pullOptions{destination: filepath.Join(root, "output"), validator: validator, attempts: 1, timeout: 3 * time.Second, validationTimeout: 3 * time.Second, accept: true}, []string{exe, "-test.run=^TestSourceProcess$"}, d
}

func TestPullPublishIncrementAndFailure(t *testing.T) {
	o, cmd, data := options(t)
	first, err := pull(o, cmd)
	if err != nil {
		t.Fatal(err)
	}
	second, err := pull(o, cmd)
	if err != nil {
		t.Fatal(err)
	}
	if first == second {
		t.Fatal("generation not replaced")
	}
	a, err := os.Stat(filepath.Join(first, "data/group/target~node.rrd"))
	if err != nil {
		t.Fatal(err)
	}
	b, err := os.Stat(filepath.Join(second, "data/group/target~node.rrd"))
	if err != nil || !os.SameFile(a, b) {
		t.Fatal("unchanged RRD was not hard-linked", err)
	}
	link, err := os.Readlink(filepath.Join(o.destination, "current"))
	if err != nil || filepath.Join(o.destination, link) != second {
		t.Fatalf("current: %s %v", link, err)
	}
	for _, p := range []string{"validation.json", "data/sync-manifest.json", "data/group/target~node.rrd"} {
		if _, err := os.Stat(filepath.Join(second, p)); err != nil {
			t.Fatal(err)
		}
	}
	if err := os.Remove(filepath.Join(data, "group/target~node.rrd")); err != nil {
		t.Fatal(err)
	}
	if err := os.Symlink("/etc/passwd", filepath.Join(data, "group/target~node.rrd")); err != nil {
		t.Fatal(err)
	}
	if _, err = pull(o, cmd); err == nil {
		t.Fatal("invalid source accepted")
	}
	link, err = os.Readlink(filepath.Join(o.destination, "current"))
	if err != nil || filepath.Join(o.destination, link) != second {
		t.Fatal("failure changed current")
	}
}

func TestReceiveRejectsUnsafeArchives(t *testing.T) {
	for _, name := range []string{"data/../../escape.rrd", "data/a/symlink.rrd", "other/x"} {
		var b bytes.Buffer
		w := tar.NewWriter(&b)
		typ := byte(tar.TypeReg)
		if strings.Contains(name, "symlink") {
			typ = tar.TypeSymlink
		}
		if err := w.WriteHeader(&tar.Header{Name: name, Mode: 0600, Typeflag: typ, Size: 0}); err != nil {
			t.Fatal(err)
		}
		w.Close()
		if err := receive(&b, t.TempDir(), "", nil, nil); err == nil {
			t.Fatalf("accepted %s", name)
		}
	}
}

func TestReuseRejectsChangedPrevious(t *testing.T) {
	c, d := fixture(t)
	var stream bytes.Buffer
	previous := t.TempDir()
	if err := os.MkdirAll(filepath.Join(previous, "group"), 0700); err != nil {
		t.Fatal(err)
	}
	old := filepath.Join(previous, "group/target~node.rrd")
	if err := os.WriteFile(old, []byte("synthetic rrd"), 0600); err != nil {
		t.Fatal(err)
	}
	f, err := os.Open(old)
	if err != nil {
		t.Fatal(err)
	}
	hash, err := hashFile(f, nil)
	f.Close()
	if err != nil {
		t.Fatal(err)
	}
	baseline := map[string]string{"group/target~node.rrd": hash}
	if err = produce(c, d, &stream, baseline); err != nil {
		t.Fatal(err)
	}
	if err = os.WriteFile(old, []byte("changed"), 0600); err != nil {
		t.Fatal(err)
	}
	if err = receive(&stream, t.TempDir(), previous, baseline, nil); err == nil {
		t.Fatal("accepted changed previous file")
	}
}

func TestPullRequiresAcceptanceAndLocks(t *testing.T) {
	o, cmd, _ := options(t)
	o.accept = false
	if _, err := pull(o, cmd); err == nil {
		t.Fatal("risk not acknowledged")
	}
	if _, err := os.Stat(o.destination); !os.IsNotExist(err) {
		t.Fatal("destination touched")
	}
	o.accept = true
	if err := os.MkdirAll(o.destination, 0700); err != nil {
		t.Fatal(err)
	}
	f, err := os.OpenFile(filepath.Join(o.destination, ".lock"), os.O_CREATE|os.O_WRONLY, 0600)
	if err != nil {
		t.Fatal(err)
	}
	defer f.Close()
	if err = syscall.Flock(int(f.Fd()), syscall.LOCK_EX|syscall.LOCK_NB); err != nil {
		t.Fatal(err)
	}
	if _, err = pull(o, cmd); err == nil {
		t.Fatal("lock ignored")
	}
}

func TestCaptureTimeout(t *testing.T) {
	start := time.Now()
	err := capture([]string{"/bin/sh", "-c", "sleep 10"}, t.TempDir(), "", nil, nil, 100*time.Millisecond)
	if err == nil || !strings.Contains(err.Error(), "timeout") {
		t.Fatalf("got %v", err)
	}
	if time.Since(start) > 3*time.Second {
		t.Fatal("timeout did not terminate process group")
	}
}

func TestFailureAndRetryPreserveCurrent(t *testing.T) {
	o, cmd, _ := options(t)
	first, err := pull(o, cmd)
	if err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(o.validator, []byte("#!/bin/sh\nexit 1\n"), 0700); err != nil {
		t.Fatal(err)
	}
	if _, err := pull(o, cmd); err == nil {
		t.Fatal("validator failure accepted")
	}
	link, err := os.Readlink(filepath.Join(o.destination, "current"))
	if err != nil || filepath.Join(o.destination, link) != first {
		t.Fatal("validator failure changed current")
	}
	if err := os.WriteFile(o.validator, []byte("#!/bin/sh\nprintf '%s' '{\"version\":1,\"rrdFiles\":1,\"missing\":[]}'\n"), 0700); err != nil {
		t.Fatal(err)
	}
	marker := filepath.Join(t.TempDir(), "attempt")
	script := filepath.Join(t.TempDir(), "source")
	body := "#!/bin/sh\nif [ ! -e " + quote(marker) + " ]; then touch " + quote(marker) + "; exit 1; fi\nexec " + quote(cmd[0]) + " " + quote(cmd[1]) + "\n"
	if err := os.WriteFile(script, []byte(body), 0700); err != nil {
		t.Fatal(err)
	}
	o.attempts = 2
	second, err := pull(o, []string{script})
	if err != nil || second == first {
		t.Fatalf("retry: %s %v", second, err)
	}
}

func TestValidatorRejectsBadReport(t *testing.T) {
	for _, report := range []string{`{"version":1,"rrdFiles":1}`, `{"version":1,"rrdFiles":0,"missing":[]}`, `{"version":1,"rrdFiles":1,"missing":[null]}`, `{}`} {
		p := filepath.Join(t.TempDir(), "validator")
		if err := os.WriteFile(p, []byte("#!/bin/sh\nprintf '%s' '"+report+"'\n"), 0700); err != nil {
			t.Fatal(err)
		}
		if _, err := validate(t.TempDir(), p, time.Second); err == nil {
			t.Fatal("accepted bad report")
		}
	}
}

func TestSSHQuoting(t *testing.T) {
	args, err := sshCommand(pullOptions{host: "example", remote: "/x' y", config: "/a b", data: "/c"})
	if err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(args[len(args)-1], `'/x'\'' y'`) {
		t.Fatal(args)
	}
	if _, err := sshCommand(pullOptions{host: "-bad"}); err == nil {
		t.Fatal("accepted unsafe host")
	}
}
