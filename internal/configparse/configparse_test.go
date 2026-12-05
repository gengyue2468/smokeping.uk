package configparse

import (
	"os"
	"path/filepath"
	"reflect"
	"strings"
	"testing"
)

func diskLoader(root string) Loader {
	return func(spec, from string) (string, []byte, string, error) {
		rel, err := IncludePath(spec, from, root)
		if err != nil {
			return "", nil, "", err
		}
		b, err := os.ReadFile(filepath.Join(root, filepath.FromSlash(rel)))
		if err != nil {
			return "", nil, "", err
		}
		return rel, b, rel, nil
	}
}

func texts(lines []Line) []string {
	out := make([]string, len(lines))
	for i, l := range lines {
		out[i] = l.Text
	}
	return out
}

func TestExpandCommentsContinuationAndDefines(t *testing.T) {
	input := strings.Join([]string{
		"# full line comment",
		`key = value # trailing`,
		`quoted = "a # b"`,
		"@define MASTER example.test",
		"host = MASTER",
		`multi = one\`,
		`two\`,
		"   three # kept on continuation",
		"",
	}, "\n")
	lines, err := Expand(Source{Name: "main", Data: []byte(input)}, nil, Limits{})
	if err != nil {
		t.Fatal(err)
	}
	want := []string{
		"key = value",
		`quoted = "a`,
		"host = example.test",
		"multi = one two three # kept on continuation",
	}
	if got := texts(lines); !reflect.DeepEqual(got, want) {
		t.Fatalf("got %q want %q", got, want)
	}
}

func TestExpandDefineIsLiteral(t *testing.T) {
	input := "@define a.c X\nabc = 1\n"
	lines, err := Expand(Source{Name: "main", Data: []byte(input)}, nil, Limits{})
	if err != nil {
		t.Fatal(err)
	}
	if got := texts(lines); !reflect.DeepEqual(got, []string{"abc = 1"}) {
		t.Fatalf("regex replacement leaked: %q", got)
	}
}

func TestExpandIncludeRelativeAndSkip(t *testing.T) {
	root := t.TempDir()
	if err := os.MkdirAll(filepath.Join(root, "sub"), 0700); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(root, "sub", "child"), []byte("child = 1\n"), 0600); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(root, "extra"), []byte("extra = 2\n"), 0600); err != nil {
		t.Fatal(err)
	}
	input := "@include sub/child\n@include missing\n@include /config/extra\nmain = 0\n"
	load := diskLoader(root)
	loader := func(spec, from string) (string, []byte, string, error) {
		name, data, canonical, err := load(spec, from)
		if err != nil && spec == "missing" {
			return "", nil, "", SkipInclude
		}
		return name, data, canonical, err
	}
	lines, err := Expand(Source{Name: "main", Data: []byte(input)}, loader, Limits{})
	if err != nil {
		t.Fatal(err)
	}
	want := []string{"child = 1", "extra = 2", "main = 0"}
	if got := texts(lines); !reflect.DeepEqual(got, want) {
		t.Fatalf("got %q want %q", got, want)
	}
}

func TestExpandIncludeCycleAndDepth(t *testing.T) {
	root := t.TempDir()
	if err := os.WriteFile(filepath.Join(root, "a"), []byte("@include b\n"), 0600); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(root, "b"), []byte("@include a\n"), 0600); err != nil {
		t.Fatal(err)
	}
	load := diskLoader(root)
	if _, err := Expand(Source{Name: "a", Data: []byte("@include b\n")}, load, Limits{}); err == nil {
		t.Fatal("accepted include cycle")
	}
	if _, err := Expand(Source{Name: "a", Data: []byte("@include b\n")}, load, Limits{MaxDepth: 1}); err == nil {
		t.Fatal("accepted include depth")
	}
}

func TestExpansionLimits(t *testing.T) {
	if _, err := Expand(Source{Name: "x", Data: []byte{0xff, 0xfe}}, nil, Limits{}); err == nil {
		t.Fatal("accepted invalid UTF-8")
	}
	if _, err := Expand(Source{Name: "x", Data: []byte("a\x00b")}, nil, Limits{}); err == nil {
		t.Fatal("accepted NUL byte")
	}
	if _, err := Expand(Source{Name: "x", Data: []byte(strings.Repeat("a", 32))}, nil, Limits{MaxLine: 8}); err == nil {
		t.Fatal("accepted long single line")
	}
}

func TestSplitFields(t *testing.T) {
	got, err := SplitFields(`"a b" 'c d' e\ f "g\"h"`)
	if err != nil {
		t.Fatal(err)
	}
	want := []string{"a b", "c d", "e f", `g"h`}
	if !reflect.DeepEqual(got, want) {
		t.Fatalf("got %q want %q", got, want)
	}
}

func TestKeyValueHeaderAndSection(t *testing.T) {
	if k, v, ok := KeyValue("key = value"); !ok || k != "key" || v != "value" {
		t.Fatalf("KeyValue: %q %q %v", k, v, ok)
	}
	if k, v, ok := KeyValue("key=value"); !ok || k != "key" || v != "value" {
		t.Fatalf("KeyValue no spaces: %q %q %v", k, v, ok)
	}
	if _, _, ok := KeyValue("no equals here"); ok {
		t.Fatal("KeyValue accepted missing '='")
	}
	if name, ok := Header("*** Database ***"); !ok || name != "Database" {
		t.Fatalf("Header: %q %v", name, ok)
	}
	if depth, name, ok := Section("++ child"); !ok || depth != 2 || name != "child" {
		t.Fatalf("Section: %d %q %v", depth, name, ok)
	}
	if !ValidKey("Probes.FPing.binary") || ValidKey("bad key") || ValidKey("") {
		t.Fatal("ValidKey mismatch")
	}
}

func TestIncludePathSandbox(t *testing.T) {
	root := t.TempDir()
	if rel, err := IncludePath("/config/pathnames", "Database", root); err != nil || rel != "pathnames" {
		t.Fatalf("config include: %q %v", rel, err)
	}
	if rel, err := IncludePath("sub/file", "dir/Database", root); err != nil || rel != "dir/sub/file" {
		t.Fatalf("relative include: %q %v", rel, err)
	}
	for _, spec := range []string{"../etc/passwd", "/etc/passwd", ""} {
		if _, err := IncludePath(spec, "Database", root); err == nil {
			t.Fatalf("accepted include %q", spec)
		}
	}
	// Cleaned paths that stay inside the root are fine.
	if rel, err := IncludePath("a/../b", "Database", root); err != nil || rel != "b" {
		t.Fatalf("cleaned include: %q %v", rel, err)
	}
}
