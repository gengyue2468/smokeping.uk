package configparse

import (
	"fmt"
	"strings"
	"testing"
)

func benchmarkConfig(n int) []byte {
	var b strings.Builder
	b.Grow(n * 96)
	b.WriteString("*** Targets ***\nprobe = FPing\nmenu = Top\ntitle = Top\n")
	for i := 0; i < n; i++ {
		fmt.Fprintf(&b, "+ group%d\nmenu = Group %d\n++ target%d\nhost = target%d.example\nremark = synthetic\n",
			i, i, i, i)
	}
	return []byte(b.String())
}

func BenchmarkExpand(b *testing.B) {
	src := Source{Name: "Targets", Data: benchmarkConfig(1000)}
	b.SetBytes(int64(len(src.Data)))
	b.ReportAllocs()
	b.ResetTimer()
	for i := 0; i < b.N; i++ {
		if _, err := Expand(src, nil, Limits{}); err != nil {
			b.Fatal(err)
		}
	}
}

func BenchmarkSplitFields(b *testing.B) {
	line := `"Last 3 Hours" 3h`
	b.ReportAllocs()
	b.ResetTimer()
	for i := 0; i < b.N; i++ {
		if _, err := SplitFields(line); err != nil {
			b.Fatal(err)
		}
	}
}
