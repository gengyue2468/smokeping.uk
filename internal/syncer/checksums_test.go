package syncer

import (
	"bytes"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"
)

func syntheticDigest() string {
	sum := sha256.Sum256([]byte("synthetic rrd"))
	return hex.EncodeToString(sum[:])
}

func reuseStage(t *testing.T) (string, string, string) {
	t.Helper()
	c, d := fixture(t)
	digest := syntheticDigest()
	var stream bytes.Buffer
	if err := produce(c, d, &stream, map[string]string{"group/target~node.rrd": digest}); err != nil {
		t.Fatal(err)
	}
	gen := filepath.Join(t.TempDir(), "gen1")
	previous := filepath.Join(gen, "data")
	if err := os.MkdirAll(filepath.Join(previous, "group"), 0700); err != nil {
		t.Fatal(err)
	}
	path := filepath.Join(previous, "group", "target~node.rrd")
	if err := os.WriteFile(path, []byte("synthetic rrd"), 0600); err != nil {
		t.Fatal(err)
	}
	info, err := os.Stat(path)
	if err != nil {
		t.Fatal(err)
	}
	if err := writeChecksums(gen, map[string]fileMeta{
		"data/group/target~node.rrd": {SHA256: digest, Size: info.Size(), Mtime: info.ModTime().UnixNano()},
	}); err != nil {
		t.Fatal(err)
	}
	return stream.String(), previous, path
}

func TestReceiveTrustsMatchingChecksumsAndRecordsReuse(t *testing.T) {
	stream, previous, old := reuseStage(t)
	stage := t.TempDir()
	baseline := map[string]string{"group/target~node.rrd": syntheticDigest()}
	if err := receive(strings.NewReader(stream), stage, previous, baseline, nil); err != nil {
		t.Fatal(err)
	}
	rebased := filepath.Join(stage, "data", "group", "target~node.rrd")
	a, err := os.Stat(old)
	if err != nil {
		t.Fatal(err)
	}
	b, err := os.Stat(rebased)
	if err != nil || !os.SameFile(a, b) {
		t.Fatal("reused file was not hard-linked", err)
	}
	if meta := readChecksums(stage); meta["data/group/target~node.rrd"].SHA256 != syntheticDigest() {
		t.Fatalf("checksums: %+v", meta)
	}
	raw, err := os.ReadFile(filepath.Join(stage, "reused.json"))
	if err != nil {
		t.Fatal(err)
	}
	var reused struct {
		Version int      `json:"version"`
		Files   []string `json:"files"`
	}
	if json.Unmarshal(raw, &reused) != nil || reused.Version != 1 || len(reused.Files) != 1 || reused.Files[0] != "group/target~node.rrd" {
		t.Fatalf("reused: %s", raw)
	}
}

func TestReceiveRehashesWhenMetadataDoesNotMatch(t *testing.T) {
	stream, previous, old := reuseStage(t)
	// Same size, different bytes, and a changed mtime: metadata must not be trusted.
	if err := os.WriteFile(old, []byte("synthetic rrX"), 0600); err != nil {
		t.Fatal(err)
	}
	later := time.Now().Add(time.Minute)
	if err := os.Chtimes(old, later, later); err != nil {
		t.Fatal(err)
	}
	baseline := map[string]string{"group/target~node.rrd": syntheticDigest()}
	if err := receive(strings.NewReader(stream), t.TempDir(), previous, baseline, nil); err == nil {
		t.Fatal("accepted a changed previous file")
	}
}

func TestProduceExpandsIncludesAndSkipsUnknownPresentation(t *testing.T) {
	c, d := fixture(t)
	if err := os.WriteFile(filepath.Join(c, "Database"), []byte("step = 300\npings = 20\nAVERAGE 0.5 1 10\n+ InfluxDB\nhost = influx.example\npassword = DONT_SEND\n"), 0600); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(c, "General"), []byte("@include extra\n"), 0600); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(c, "extra"), []byte("display_name = Included\npassword = DONT_SEND\n"), 0600); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(c, "Slaves"), []byte("+ node.one\ndisplay_name = Node One\ncolor = abc123\nsecret = DONT_SEND\n++ override\nProbes.FPing.binary = /usr/bin/fping\n"), 0600); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(c, "Presentation"), []byte("+ overview\nrange = 10h\n+ multihost\ncolors = ff0000\n+ hierarchies\n++ nested\ntitle = Nested\n+ detail\n\"Last 3 Hours\" 3h\n"), 0600); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(c, "Targets"), []byte("+ group\n++ target\nhost = example.test\nmultihost = example\n"), 0600); err != nil {
		t.Fatal(err)
	}
	if err := os.Rename(filepath.Join(d, "group", "target~node.rrd"), filepath.Join(d, "group", "target~node.one.rrd")); err != nil {
		t.Fatal(err)
	}
	var b bytes.Buffer
	if err := produce(c, d, &b, nil); err != nil {
		t.Fatal(err)
	}
	entries := unpack(t, b.Bytes())
	general := entries["config/General"]
	if !strings.Contains(general, "display_name = Included") || strings.Contains(general, "DONT_SEND") || strings.Contains(general, "@include") {
		t.Fatalf("general: %q", general)
	}
	database := entries["config/Database"]
	if !strings.Contains(database, "AVERAGE 0.5 1 10") || strings.Contains(database, "InfluxDB") || strings.Contains(database, "DONT_SEND") {
		t.Fatalf("database: %q", database)
	}
	presentation := entries["config/Presentation"]
	for _, bad := range []string{"multihost", "hierarchies", "colors", "title = Nested"} {
		if strings.Contains(presentation, bad) {
			t.Fatalf("presentation kept %q: %q", bad, presentation)
		}
	}
	if !strings.Contains(presentation, `"Last 3 Hours" 3h`) || !strings.Contains(presentation, "range = 10h") {
		t.Fatalf("presentation: %q", presentation)
	}
	slaves := entries["config/Slaves"]
	if !strings.Contains(slaves, "+ node.one") || strings.Contains(slaves, "DONT_SEND") {
		t.Fatalf("slaves: %q", slaves)
	}
	targets := entries["config/Targets"]
	if !strings.Contains(targets, "host = example.test") || strings.Contains(targets, "multihost") {
		t.Fatalf("targets: %q", targets)
	}
	if _, ok := entries["data/group/target~node.one.rrd"]; !ok {
		t.Fatal("dotted slave RRD was not captured")
	}
}
