package reader

/*
#cgo pkg-config: librrd
#include <rrd.h>
#include <stdlib.h>
static void free_strings(char **p, unsigned long n) {
 if (!p) return;
 for (unsigned long i = 0; i < n; i++) rrd_freemem(p[i]);
 rrd_freemem(p);
}
*/
import "C"
import (
	"fmt"
	"math"
	"strconv"
	"unsafe"
)

type rrdReader interface {
	Last(string) (int64, map[string]float64, error)
	Fetch(string, string, int64, int64, int64) (int64, int64, []string, [][]float64, error)
}

const maxFetchRows = 110000
const maxFetchCells = 4000000

type nativeRRD struct{}

func (nativeRRD) Last(path string) (int64, map[string]float64, error) {
	p := C.CString(path)
	defer C.free(unsafe.Pointer(p))
	var stamp C.time_t
	var count C.ulong
	var names, values **C.char
	if C.rrd_lastupdate_r(p, &stamp, &count, &names, &values) != 0 {
		return 0, nil, fmt.Errorf("rrd lastupdate failed")
	}
	defer C.free_strings(names, count)
	defer C.free_strings(values, count)
	ns := unsafe.Slice(names, int(count))
	vs := unsafe.Slice(values, int(count))
	result := make(map[string]float64, int(count))
	for i := range ns {
		v, e := strconv.ParseFloat(C.GoString(vs[i]), 64)
		if e == nil {
			result[C.GoString(ns[i])] = v
		}
	}
	return int64(stamp), result, nil
}
func (nativeRRD) Fetch(path, cf string, start, end, step int64) (int64, int64, []string, [][]float64, error) {
	p := C.CString(path)
	defer C.free(unsafe.Pointer(p))
	c := C.CString(cf)
	defer C.free(unsafe.Pointer(c))
	s, t := C.time_t(start), C.time_t(end)
	st := C.ulong(step)
	var count C.ulong
	var names **C.char
	var data *C.rrd_value_t
	if C.rrd_fetch_r(p, c, &s, &t, &st, &count, &names, &data) != 0 {
		return 0, 0, nil, nil, fmt.Errorf("rrd fetch failed")
	}
	defer C.free_strings(names, count)
	defer C.rrd_freemem(unsafe.Pointer(data))
	if st == 0 || int64(t) < int64(s) || count > 103 {
		return 0, 0, nil, nil, fmt.Errorf("invalid RRD output")
	}
	rows := (int64(t) - int64(s)) / int64(st)
	if rows > maxFetchRows || rows < 0 || int64(st) < step || rows*int64(count) > maxFetchCells {
		return 0, 0, nil, nil, fmt.Errorf("unexpected RRD resolution")
	}
	ns := unsafe.Slice(names, int(count))
	outNames := make([]string, int(count))
	for i := range ns {
		outNames[i] = C.GoString(ns[i])
	}
	raw := unsafe.Slice(data, int(rows)*int(count))
	out := make([][]float64, int(rows))
	flat := make([]float64, int(rows)*int(count))
	for i := range flat {
		flat[i] = float64(raw[i])
	}
	for i := range out {
		out[i] = flat[i*int(count) : (i+1)*int(count)]
	}
	return int64(s), int64(st), outNames, out, nil
}
func valid(v float64) bool { return !math.IsNaN(v) && !math.IsInf(v, 0) && v >= 0 }
