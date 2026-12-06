package syncer

import "io"

const compressionKey = "\x01compression"

type transferStats struct {
	baselineBytes, applicationBytes, tarBytes int64
	rrdBytes, reusedBytes, deltaReusedBytes   int64
	fullFiles, reusedFiles, deltaFiles        int
	compressed                                bool
}

type countReader struct {
	r io.Reader
	n int64
}

func (r *countReader) Read(p []byte) (int, error) {
	n, err := r.r.Read(p)
	r.n += int64(n)
	return n, err
}
func ratio(n, d int64) float64 {
	if d == 0 {
		return 0
	}
	return float64(n) / float64(d)
}
