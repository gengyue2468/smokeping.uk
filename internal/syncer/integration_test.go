package syncer

import (
	"encoding/json"
	"fmt"
	"os"
	"os/exec"
	"path/filepath"
	"testing"
	"time"
)

func TestRealValidatorRRD(t *testing.T) {
	if _, err := exec.LookPath("cc"); err != nil {
		t.Skip("C compiler unavailable")
	}
	root := t.TempDir()
	helper := filepath.Join(root, "create.c")
	binary := filepath.Join(root, "create")
	src := `#include <rrd.h>
#include <time.h>
int main(int argc, char **argv) {
 const char *args[]={"DS:median:GAUGE:600:U:U", "RRA:AVERAGE:0.5:1:2000"};
 return argc != 2 || rrd_create_r(argv[1],300,time(NULL)-600,2,args) != 0;
}`
	if err := os.WriteFile(helper, []byte(src), 0600); err != nil {
		t.Fatal(err)
	}
	if out, err := exec.Command("cc", helper, "-lrrd", "-o", binary).CombinedOutput(); err != nil {
		t.Skipf("librrd development files unavailable: %s", out)
	}
	reader := filepath.Join(root, "smokeping-reader")
	cmd := exec.Command("go", "build", "-o", reader, "./cmd/smokeping-reader")
	cmd.Dir = "../.." // repository root (single Go module)
	if out, err := cmd.CombinedOutput(); err != nil {
		t.Fatalf("reader build: %v: %s", err, out)
	}
	c := filepath.Join(root, "config")
	d := filepath.Join(root, "data")
	if err := os.MkdirAll(c, 0700); err != nil {
		t.Fatal(err)
	}
	if err := os.MkdirAll(filepath.Join(d, "Group"), 0700); err != nil {
		t.Fatal(err)
	}
	values := map[string]string{"Database": "step = 300\npings = 2\nAVERAGE 0.5 1 2000\n", "General": "display_name = Master\npassword = hidden\n", "Slaves": "+ agent\ndisplay_name = Agent\n", "Targets": "slaves = agent\n+ Group\n++ Site\nhost = test.example\n", "Presentation": "+ overview\nrange = 10h\n"}
	for name, value := range values {
		if err := os.WriteFile(filepath.Join(c, name), []byte(value), 0600); err != nil {
			t.Fatal(err)
		}
	}
	rrd := filepath.Join(d, "Group/Site.rrd")
	if out, err := exec.Command(binary, rrd).CombinedOutput(); err != nil {
		t.Fatalf("create RRD: %v %s", err, out)
	}
	t.Setenv("SYNC_TEST_SOURCE", "1")
	t.Setenv("SYNC_TEST_CONFIG", c)
	t.Setenv("SYNC_TEST_DATA", d)
	exe, err := os.Executable()
	if err != nil {
		t.Fatal(err)
	}
	o := pullOptions{destination: filepath.Join(root, "dest"), validator: reader, attempts: 1, timeout: 10 * time.Second, validationTimeout: 10 * time.Second, accept: true}
	source := []string{exe, "-test.run=^TestSourceProcess$"}
	first, err := pull(o, source)
	if err != nil {
		t.Fatal(err)
	}
	b, err := os.ReadFile(filepath.Join(first, "validation.json"))
	if err != nil {
		t.Fatal(err)
	}
	var report validationReport
	if err = json.Unmarshal(b, &report); err != nil || report.RRDFiles != 1 || fmt.Sprint(report.Missing) != "[Group/Site~agent.rrd]" {
		t.Fatalf("report %s %v", b, err)
	}
	second, err := pull(o, source)
	if err != nil {
		t.Fatal(err)
	}
	a, err := os.Stat(filepath.Join(first, "data/Group/Site.rrd"))
	if err != nil {
		t.Fatal(err)
	}
	z, err := os.Stat(filepath.Join(second, "data/Group/Site.rrd"))
	if err != nil || !os.SameFile(a, z) {
		t.Fatal("RRD not reused", err)
	}
	if err = os.WriteFile(rrd, []byte("corrupt"), 0600); err != nil {
		t.Fatal(err)
	}
	if _, err = pull(o, source); err == nil {
		t.Fatal("accepted corrupt RRD")
	}
	link, err := os.Readlink(filepath.Join(o.destination, "current"))
	if err != nil || filepath.Join(o.destination, link) != second {
		t.Fatal("failed validation changed current")
	}
}
