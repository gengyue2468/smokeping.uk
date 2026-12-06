package syncer

import (
	"bytes"
	"encoding/json"
	"io"
	"os"
	"path/filepath"
	"testing"
)

func TestTransferSource(t *testing.T) {
	mode := os.Getenv("SYNC_TRANSFER_MODE")
	if mode == "" {
		return
	}
	raw, err := io.ReadAll(os.Stdin)
	if err != nil {
		os.Exit(2)
	}
	c, d := os.Getenv("SYNC_TEST_CONFIG"), os.Getenv("SYNC_TEST_DATA")
	var out bytes.Buffer
	if mode == "legacy" {
		var baseline map[string]string
		if json.Unmarshal(raw, &baseline) != nil {
			os.Exit(3)
		}
		err = produce(c, d, &out, baseline)
	} else {
		err = Run([]string{"source", "--config-dir", c, "--data-dir", d}, bytes.NewReader(raw), &out)
	}
	if err != nil {
		os.Exit(4)
	}
	b := out.Bytes()
	switch mode {
	case "truncated":
		b = b[:len(b)-4]
	case "corrupt":
		b[len(b)-8] ^= 0xff
	}
	if _, err = os.Stdout.Write(b); err != nil {
		os.Exit(5)
	}
	os.Exit(0)
}

func TestTransferCompatibilityAndFailure(t *testing.T) {
	o, _, _ := options(t)
	exe, err := os.Executable()
	if err != nil {
		t.Fatal(err)
	}
	cmd := []string{exe, "-test.run=^TestTransferSource$"}
	t.Setenv("SYNC_TRANSFER_MODE", "legacy")
	first, err := pull(o, cmd)
	if err != nil {
		t.Fatal(err)
	}
	t.Setenv("SYNC_TRANSFER_MODE", "gzip")
	second, err := pull(o, cmd)
	if err != nil {
		t.Fatal(err)
	}
	if first == second {
		t.Fatal("generation unchanged")
	}
	for _, mode := range []string{"truncated", "corrupt"} {
		t.Setenv("SYNC_TRANSFER_MODE", mode)
		if _, err = pull(o, cmd); err == nil {
			t.Fatalf("accepted %s gzip", mode)
		}
		link, e := os.Readlink(filepath.Join(o.destination, "current"))
		if e != nil || filepath.Join(o.destination, link) != second {
			t.Fatalf("%s changed current: %v", mode, e)
		}
	}
}

func TestLegacyClientReceivesTar(t *testing.T) {
	c, d := fixture(t)
	var stream bytes.Buffer
	if err := Run([]string{"source", "--config-dir", c, "--data-dir", d}, bytes.NewReader([]byte(`{}`)), &stream); err != nil {
		t.Fatal(err)
	}
	if err := receive(bytes.NewReader(stream.Bytes()), t.TempDir(), "", nil, nil); err != nil {
		t.Fatal(err)
	}
}

func TestCaptureReportsApplicationBytes(t *testing.T) {
	o, cmd, data := options(t)
	path := filepath.Join(data, "group/target~node.rrd")
	content := bytes.Repeat([]byte("rrd data"), 32768)
	if err := os.WriteFile(path, content, 0600); err != nil {
		t.Fatal(err)
	}
	first, err := pull(o, cmd)
	if err != nil {
		t.Fatal(err)
	}
	content[0] = 'X'
	if err = os.WriteFile(path, content, 0600); err != nil {
		t.Fatal(err)
	}
	previous, baseline, meta, err := previousFiles(o.destination)
	if err != nil || previous != filepath.Join(first, "data") {
		t.Fatal(err)
	}
	stats := &transferStats{}
	if err = captureStats(cmd, t.TempDir(), previous, baseline, meta, o.timeout, stats); err != nil {
		t.Fatal(err)
	}
	if !stats.compressed || stats.baselineBytes == 0 || stats.applicationBytes <= 0 || stats.tarBytes <= stats.applicationBytes || stats.deltaFiles != 1 || stats.deltaReusedBytes <= 0 || stats.rrdBytes != int64(len(content)) {
		t.Fatalf("bad transfer stats: %+v", stats)
	}
	full := &transferStats{}
	if err = captureStats(cmd, t.TempDir(), previous, baseline, meta, o.timeout, full, true); err != nil {
		t.Fatal(err)
	}
	if !full.compressed || full.fullFiles != 1 || full.deltaFiles != 0 {
		t.Fatalf("no-delta did not select full transfer: %+v", full)
	}

}
