package syncer

import (
	"archive/tar"
	"crypto/sha256"
	"encoding/base64"
	"encoding/binary"
	"encoding/hex"
	"errors"
	"io"
	"os"
	"sort"
	"strings"
)

const deltaBlock = 64 << 10
const deltaBudget = 4 << 20
const deltaPrefix = "\x01delta/"

// deltaSignatures extends the legacy string map using keys that cannot be RRD
// paths. Legacy sources ignore them, while legacy clients never request deltas.
func deltaSignatures(previous string, baseline map[string]string) map[string]string {
	result := make(map[string]string, len(baseline))
	names := make([]string, 0, len(baseline))
	for name, digest := range baseline {
		result[name] = digest
		names = append(names, name)
	}
	if previous == "" {
		return result
	}
	root, err := openDir(previous)
	if err != nil {
		return result
	}
	defer root.Close()
	sort.Strings(names)
	budget := deltaBudget
	for _, name := range names {
		f, err := openAt(root, strings.Split(name, "/"))
		if err != nil {
			continue
		}
		st, err := f.Stat()
		if err != nil || st.Size() <= 0 || st.Size() > maxRRD {
			f.Close()
			continue
		}
		blocks := int((st.Size() + deltaBlock - 1) / deltaBlock)
		if blocks*44+len(name)+32 > budget {
			f.Close()
			continue
		}
		signatures := make([]byte, 8, 8+blocks*sha256.Size)
		binary.BigEndian.PutUint64(signatures, uint64(st.Size()))
		hash := sha256.New()
		buf := make([]byte, deltaBlock)
		limited := io.LimitReader(f, st.Size())
		for {
			n, er := io.ReadFull(limited, buf)
			if n > 0 {
				hash.Write(buf[:n])
				sum := sha256.Sum256(buf[:n])
				signatures = append(signatures, sum[:]...)
			}
			if er == io.EOF || er == io.ErrUnexpectedEOF {
				break
			}
			if er != nil {
				signatures = nil
				break
			}
		}
		f.Close()
		if len(signatures) != 8+blocks*sha256.Size || hex.EncodeToString(hash.Sum(nil)) != baseline[name] {
			continue
		}
		encoded := base64.StdEncoding.EncodeToString(signatures)
		result[deltaPrefix+name] = encoded
		budget -= len(encoded) + len(name) + 32
	}
	return result
}

// emitDelta runs while emitRRD holds the source's advisory read lock.
func emitDelta(t *tar.Writer, f *os.File, name, base, digest, signature string, size int64) (bool, error) {
	sig, err := base64.StdEncoding.DecodeString(signature)
	blocks := int((size + deltaBlock - 1) / deltaBlock)
	if err != nil || len(sig) != 8+blocks*sha256.Size || binary.BigEndian.Uint64(sig[:8]) != uint64(size) || !digestRE.MatchString(base) {
		return false, nil
	}
	sig = sig[8:]
	bitmap := make([]byte, (blocks+7)/8)
	buf := make([]byte, deltaBlock)
	if _, err = f.Seek(0, io.SeekStart); err != nil {
		return false, err
	}
	var changed int64
	for i := 0; i < blocks; i++ {
		n := int64(deltaBlock)
		if remaining := size - int64(i)*deltaBlock; remaining < n {
			n = remaining
		}
		if _, err = io.ReadFull(f, buf[:n]); err != nil {
			return false, err
		}
		sum := sha256.Sum256(buf[:n])
		if string(sum[:]) != string(sig[i*sha256.Size:(i+1)*sha256.Size]) {
			bitmap[i/8] |= 1 << uint(i%8)
			changed += n
		}
	}
	length := int64(8+128+len(bitmap)) + changed
	if length >= size {
		return false, nil
	}
	if err = t.WriteHeader(&tar.Header{Name: "delta/" + name, Mode: 0600, Size: length}); err != nil {
		return false, err
	}
	var sizeBytes [8]byte
	binary.BigEndian.PutUint64(sizeBytes[:], uint64(size))
	for _, data := range [][]byte{sizeBytes[:], []byte(base), []byte(digest), bitmap} {
		if _, err = t.Write(data); err != nil {
			return false, err
		}
	}
	for i := 0; i < blocks; i++ {
		if bitmap[i/8] == 0 || bitmap[i/8]&(1<<uint(i%8)) == 0 {
			continue
		}
		n := int64(deltaBlock)
		if rem := size - int64(i)*deltaBlock; rem < n {
			n = rem
		}
		if _, err = f.Seek(int64(i)*deltaBlock, io.SeekStart); err != nil {
			return false, err
		}
		if _, err = copySized(t, f, n); err != nil {
			return false, err
		}
	}
	return true, nil
}

func receiveDelta(r io.Reader, old *os.File, dest *os.File, base string, memberSize int64, stats *transferStats) (string, int64, error) {
	var header [136]byte
	if _, err := io.ReadFull(r, header[:]); err != nil {
		return "", 0, err
	}
	size := int64(binary.BigEndian.Uint64(header[:8]))
	expectedBase, expected := string(header[8:72]), string(header[72:136])
	if size <= 0 || size > maxRRD || !digestRE.MatchString(expected) || expectedBase != base || !digestRE.MatchString(base) {
		return "", 0, errors.New("invalid delta header")
	}
	info, err := old.Stat()
	if err != nil || info.Size() != size {
		return "", 0, errors.New("invalid delta base size")
	}
	digest, err := hashFile(old, nil)
	if err != nil || digest != base {
		return "", 0, errors.New("delta base mismatch")
	}
	blocks := int((size + deltaBlock - 1) / deltaBlock)
	bitmap := make([]byte, (blocks+7)/8)
	if _, err = io.ReadFull(r, bitmap); err != nil {
		return "", 0, err
	}
	if blocks%8 != 0 && bitmap[len(bitmap)-1]>>uint(blocks%8) != 0 {
		return "", 0, errors.New("invalid delta bitmap")
	}
	hash := sha256.New()
	output := io.MultiWriter(dest, hash)
	var changed int64
	for i := 0; i < blocks; i++ {
		n := int64(deltaBlock)
		if rem := size - int64(i)*deltaBlock; rem < n {
			n = rem
		}
		if bitmap[i/8]&(1<<uint(i%8)) != 0 {
			changed += n
			if _, err = copySized(output, r, n); err != nil {
				return "", 0, err
			}
		} else {
			if _, err = old.Seek(int64(i)*deltaBlock, io.SeekStart); err != nil {
				return "", 0, err
			}
			if _, err = copySized(output, old, n); err != nil {
				return "", 0, err
			}
		}
	}
	if int64(len(header)+len(bitmap))+changed != memberSize || hex.EncodeToString(hash.Sum(nil)) != expected {
		return "", 0, errors.New("invalid delta content")
	}
	stats.deltaReusedBytes += size - changed
	return expected, size, nil
}
