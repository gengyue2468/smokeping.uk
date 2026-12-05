package reader

import (
	"os"
	"path/filepath"
	"reflect"
	"testing"
	"time"
)

func writeConfigDir(t *testing.T, files map[string]string) string {
	t.Helper()
	dir := filepath.Join(t.TempDir(), "config")
	if err := os.MkdirAll(dir, 0700); err != nil {
		t.Fatal(err)
	}
	for name, content := range files {
		if err := os.WriteFile(filepath.Join(dir, name), []byte(content), 0600); err != nil {
			t.Fatal(err)
		}
	}
	return dir
}

func TestParseConfigGrammarCompatibility(t *testing.T) {
	dir := writeConfigDir(t, map[string]string{
		"Database": "*** Database ***\nstep = 60\npings = 5\nAVERAGE 0.5 1 10\nMIN 0.5 12 10\n" +
			"+ InfluxDB\nhost = influx.example\npassword = DONT_EXPOSE\n",
		"General": "*** General ***\n@define MASTER master.example\ndisplay_name = MASTER\n@include common\n",
		"common":  "owner = operations\n# comments are allowed anywhere\n",
		"Slaves": "*** Slaves ***\nsecrets = /etc/smokeping/secrets\n" +
			"+ node.one\ndisplay_name = Node One\ncolor = aBc123\n" +
			"++ override\nProbes.FPing.binary = /usr/bin/fping\n",
		"Targets": "*** Targets ***\nprobe = FPing\nmenu = Top\ntitle = Top\n" +
			"+ Region\nmenu = Region\n" +
			"++ Site\nhost = site.example\npings = 7\nstep = 120\nslaves = node.one\nremark = hello # trailing comment\n",
		"Presentation": "*** Presentation ***\ntemplate = /etc/smokeping/base.html\n" +
			"+ overview\nwidth = 800\nheight = 200\nrange = 2w\n" +
			"+ detail\nwidth = 500\nheight = 200\n\"Last 90 minutes\" 90m\n\"Last 1 year\" 1y\n" +
			"+ multihost\ncolors = ff0000 00ff00\n" +
			"+ hierarchies\n++ nested\ntitle = Nested\n++ nested2\ntitle = Other\n" +
			"+ charts\nmenu = Charts\ntitle = Charts\n++ loss\nmenu = Loss\ntitle = Loss\nsorter = Loss(entries=>5)\n",
	})
	m, err := parseConfig(dir)
	if err != nil {
		t.Fatal(err)
	}
	if m.Step != 60 || m.Pings != 5 || len(m.Archives) != 2 || m.Archives[1].Resolution != 720 {
		t.Fatalf("database: %+v", m)
	}
	if m.Sources[0].Name != "master.example" {
		t.Fatalf("general display_name: %q", m.Sources[0].Name)
	}
	if len(m.Sources) != 2 || m.Sources[1].ID != "node.one" || m.Sources[1].Color == nil || *m.Sources[1].Color != "#aBc123" {
		t.Fatalf("slaves: %+v", m.Sources)
	}
	var site *Node
	for i := range m.Targets {
		if m.Targets[i].ID == "Region.Site" {
			site = &m.Targets[i]
		}
	}
	if site == nil || site.Host == nil || site.Step != 120 || site.Pings != 7 {
		t.Fatalf("target: %+v", site)
	}
	if !reflect.DeepEqual(site.Sources, []string{"master", "node.one"}) {
		t.Fatalf("target sources: %v", site.Sources)
	}
	if site.Remark == nil || *site.Remark != "hello" {
		t.Fatalf("target remark: %v", site.Remark)
	}
	if m.Presentation.Overview != 2*7*86400 {
		t.Fatalf("overview: %d", m.Presentation.Overview)
	}
	if len(m.Presentation.Detail) != 2 || m.Presentation.Detail[0]["seconds"] != int64(5400) || m.Presentation.Detail[1]["seconds"] != int64(365*86400) {
		t.Fatalf("detail: %+v", m.Presentation.Detail)
	}
	if len(m.Presentation.Charts) != 1 {
		t.Fatalf("charts: %+v", m.Presentation.Charts)
	}
	c := m.Presentation.Charts[0]
	if c.ID != "loss" || c.Metric != "loss" || c.Unit != "percent" || c.Limit != 5 || m.ChartLimits["loss"] != 5 {
		t.Fatalf("chart: %+v %v", c, m.ChartLimits)
	}
}

func TestParseConfigRejectsDuplicatesAndBadValues(t *testing.T) {
	cases := map[string]map[string]string{
		"duplicate": {
			"Database": "step = 60\nstep = 120\npings = 5\nAVERAGE 0.5 1 10\n",
			"General":  "display_name = Master\n",
			"Slaves":   "", "Targets": "",
			"Presentation": "+ overview\nrange = 10h\n",
		},
		"range": {
			"Database": "step = 60\npings = 5\nAVERAGE 0.5 1 10\n",
			"General":  "display_name = Master\n",
			"Slaves":   "", "Targets": "",
			"Presentation": "+ overview\nrange = 2weeks\n",
		},
		"missing-step": {
			"Database": "pings = 5\nAVERAGE 0.5 1 10\n",
			"General":  "display_name = Master\n",
			"Slaves":   "", "Targets": "",
			"Presentation": "+ overview\nrange = 10h\n",
		},
	}
	for name, files := range cases {
		t.Run(name, func(t *testing.T) {
			if _, err := parseConfig(writeConfigDir(t, files)); err == nil {
				t.Fatal("accepted invalid configuration")
			}
		})
	}
}

type recordingRRD struct {
	fakeRRD
	step int64
	end  int64
}

func (r *recordingRRD) Fetch(_ string, _ string, start, end, step int64) (int64, int64, []string, [][]float64, error) {
	r.step, r.end = step, end
	return r.fakeRRD.Fetch("", "", start, end, step)
}

func TestHistoryUsesTargetStepAndDottedSlave(t *testing.T) {
	e, root := fixture(t)
	if err := os.WriteFile(filepath.Join(root, "config", "Slaves"), []byte("+ agent.one\ndisplay_name = Agent\ncolor = abc123\n"), 0600); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(root, "config", "Targets"), []byte("probe = FPing\nslaves = agent.one\n+ Group\n++ Site\nhost = test.example\nstep = 600\n"), 0600); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(root, "data", "Group", "Site~agent.one.rrd"), nil, 0600); err != nil {
		t.Fatal(err)
	}
	if err := e.configuration(); err != nil {
		t.Fatal(err)
	}
	rec := &recordingRRD{fakeRRD: fakeRRD{}}
	e.rrd = rec
	e.now = func() time.Time { return time.Unix(fixedTime, 0) }
	if _, _, err := e.respond("/v1/history?target=Group.Site&sources=agent.one&range=3h&points=100"); err != nil {
		t.Fatal(err)
	}
	if rec.step != 600 || rec.end%600 != 0 {
		t.Fatalf("requested step %d end %d", rec.step, rec.end)
	}
}
