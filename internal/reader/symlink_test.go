package reader

import (
	"net/http/httptest"
	"os"
	"path/filepath"
	"testing"
)

func TestSymlinkContainmentContract(t *testing.T) {
	for _, kind := range []string{"existing-file", "dangling-file", "outside-directory", "inside-file", "missing-file"} {
		t.Run(kind, func(t *testing.T) {
			e, root := fixture(t)
			fake := &fakeRRD{}
			e.rrd = fake
			outside := filepath.Join(root, "outside")
			if err := os.Mkdir(outside, 0755); err != nil {
				t.Fatal(err)
			}
			file := filepath.Join(root, "data/Group/Site.rrd")
			switch kind {
			case "existing-file":
				p := filepath.Join(outside, "file.rrd")
				if err := os.WriteFile(p, nil, 0600); err != nil {
					t.Fatal(err)
				}
				if err := os.Symlink(p, file); err != nil {
					t.Fatal(err)
				}
			case "dangling-file":
				if err := os.Symlink(filepath.Join(outside, "missing.rrd"), file); err != nil {
					t.Fatal(err)
				}
			case "outside-directory":
				if err := os.Remove(filepath.Dir(file)); err != nil {
					t.Fatal(err)
				}
				if err := os.Symlink(outside, filepath.Dir(file)); err != nil {
					t.Fatal(err)
				}
			case "inside-file":
				if err := os.WriteFile(filepath.Join(root, "data/actual.rrd"), nil, 0600); err != nil {
					t.Fatal(err)
				}
				if err := os.Symlink("../actual.rrd", file); err != nil {
					t.Fatal(err)
				}
			}
			for _, uri := range []string{"/v1/summary", "/v1/history?target=Group.Site&sources=master"} {
				w := httptest.NewRecorder()
				handler(e).ServeHTTP(w, httptest.NewRequest("GET", uri, nil))
				outsideCase := kind == "existing-file" || kind == "dangling-file" || kind == "outside-directory"
				if outsideCase {
					if w.Code != 404 || decode(t, w.Body.Bytes())["error"] != "series_not_found" {
						t.Fatalf("%s: %d %s", uri, w.Code, w.Body.String())
					}
				} else if w.Code != 200 {
					t.Fatalf("%s: %d %s", uri, w.Code, w.Body.String())
				}
			}
			if (kind == "existing-file" || kind == "dangling-file" || kind == "outside-directory") && fake.calls != 0 {
				t.Fatal("RRD reader accessed outside path")
			}
		})
	}
}
