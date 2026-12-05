package configparse

import "testing"

func FuzzExpand(f *testing.F) {
	for _, s := range []string{
		"",
		"*** General ***\ndisplay_name = Master\n",
		"@define x 1\na = x\n",
		"@include other\n",
		"line \\\n continued\n",
		"# comment\n",
		"\"quoted # text\"\n",
		"+++ deep\n",
	} {
		f.Add(s)
	}
	f.Fuzz(func(t *testing.T, data string) {
		loader := func(string, string) (string, []byte, string, error) {
			return "", nil, "", SkipInclude
		}
		// The only contract is "never panic and never hang"; invalid input is
		// expected to return an error.
		_, _ = Expand(Source{Name: "fuzz", Data: []byte(data)}, loader, DefaultLimits)
	})
}
