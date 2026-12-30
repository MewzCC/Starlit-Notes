package blog

import (
	"context"
	"crypto/sha256"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log/slog"
	"net/http"
	"net/netip"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"sync/atomic"
	"time"

	"github.com/lionsoul2014/ip2region/binding/golang/xdb"
)

const (
	metaBase   = "https://raw.githubusercontent.com/MetaCubeX/meta-rules-dat/release/"
	regionBase = "https://raw.githubusercontent.com/lionsoul2014/ip2region/master/data/"
	maxGeoSize = 96 << 20
)

var geoFiles = [...]struct{ name, base string }{
	{"country.mmdb", metaBase}, {"GeoLite2-ASN.mmdb", metaBase},
	{"ip2region_v4.xdb", regionBase}, {"ip2region_v6.xdb", regionBase},
}

type geoPlan struct {
	Enabled bool `json:"enabled"`
	Weekly  bool `json:"weekly"`
	Hour    int  `json:"hour"`
}
type geoVersion struct {
	Name   string `json:"name"`
	Built  string `json:"built"`
	Digest string `json:"digest"`
	ETag   string `json:"etag,omitempty"`
}
type geoState struct {
	Plan      geoPlan       `json:"plan"`
	Versions  [4]geoVersion `json:"versions"`
	Directory string        `json:"directory"`
	Checked   string        `json:"checked"`
	Updated   string        `json:"updated"`
	Next      string        `json:"next"`
	Message   string        `json:"message"`
	Failed    bool          `json:"failed"`
}
type geoManager struct {
	current atomic.Pointer[regionDB]
	mu      sync.Mutex
	state   geoState
	running bool
	root    string
	builtin string
	client  *http.Client
	ctx     context.Context
	cancel  context.CancelFunc
	wg      sync.WaitGroup
}

func (p geoPlan) next(t time.Time) string {
	if !p.Enabled {
		return ""
	}
	local := t.In(time.FixedZone("UTC+8", 8*3600))
	next := time.Date(local.Year(), local.Month(), local.Day(), p.Hour, 0, 0, 0, local.Location())
	for !next.After(local) || p.Weekly && next.Weekday() != time.Monday {
		next = next.AddDate(0, 0, 1)
	}
	return next.UTC().Format(time.RFC3339)
}

func geoVersions(dir string, db regionDB) (versions [4]geoVersion) {
	for i, file := range geoFiles {
		v := geoVersion{Name: file.name}
		versions[i] = v
		if dir == "" {
			continue
		}
		var built time.Time
		switch i {
		case 0, 1:
			reader := db.country
			if i == 1 {
				reader = db.asn
			}
			if reader == nil {
				continue
			}
			built = reader.Metadata.BuildTime()
		case 2, 3:
			data := db.v4
			if i == 3 {
				data = db.v6
			}
			h, err := xdb.NewHeader(data)
			if err != nil {
				continue
			}
			built = time.Unix(int64(h.CreatedAt), 0)
		}
		f, err := os.Open(filepath.Join(dir, file.name))
		if err != nil {
			continue
		}
		hash := sha256.New()
		_, err = io.Copy(hash, f)
		f.Close()
		if err == nil {
			v.Digest = fmt.Sprintf("%x", hash.Sum(nil))
			v.Built = built.UTC().Format(time.RFC3339)
			versions[i] = v
		}
	}
	return
}

func (m *geoManager) start(cfg Config) {
	m.ctx, m.cancel = context.WithCancel(context.Background())
	m.root = filepath.Join(cfg.UploadDir, ".ipdb")
	m.builtin = cfg.GeoDir
	m.client = &http.Client{Timeout: 2 * time.Minute, CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }}
	m.state.Plan.Hour = 3
	if raw, err := os.ReadFile(filepath.Join(m.root, "state.json")); err == nil {
		var s geoState
		if json.Unmarshal(raw, &s) == nil && s.Plan.Hour >= 0 && s.Plan.Hour < 24 {
			m.state = s
			if strings.HasPrefix(s.Directory, "release-") && filepath.Base(s.Directory) == s.Directory {
				dir := filepath.Join(m.root, s.Directory)
				db := loadRegions(dir)
				versions := geoVersions(dir, db)
				ok := true
				for i, v := range versions {
					if v.Digest == "" || v.Digest != s.Versions[i].Digest {
						ok = false
					}
				}
				if ok {
					m.current.Store(&db)
				}
			}
		}
	}
	if m.current.Load() == nil {
		db := loadRegions(cfg.GeoDir)
		m.current.Store(&db)
		versions := geoVersions(cfg.GeoDir, db)
		for i, v := range versions {
			if v.Digest != "" && v.Digest == m.state.Versions[i].Digest {
				versions[i].ETag = m.state.Versions[i].ETag
			}
		}
		m.state.Versions = versions
		if m.state.Directory != "" {
			m.state.Directory = ""
			m.state.Updated = ""
			m.state.Failed = true
			m.state.Message = "本地更新文件校验失败，已回退到内置库"
		}
	}
	m.wg.Go(func() {
		ticker := time.NewTicker(time.Minute)
		defer ticker.Stop()
		for {
			m.tryStart(true)
			select {
			case <-m.ctx.Done():
				return
			case <-ticker.C:
			}
		}
	})
}

func (m *geoManager) stop() {
	if m.cancel != nil {
		m.cancel()
		m.wg.Wait()
	}
}

// The manifest is the commit point. A failed update cannot replace the live snapshot.
func (m *geoManager) save(s geoState) error {
	if err := os.MkdirAll(m.root, 0700); err != nil {
		return err
	}
	f, err := os.CreateTemp(m.root, "state-")
	if err != nil {
		return err
	}
	defer os.Remove(f.Name())
	err = json.NewEncoder(f).Encode(s)
	if err == nil {
		err = f.Sync()
	}
	closeErr := f.Close()
	if err != nil {
		return err
	}
	if closeErr != nil {
		return closeErr
	}
	if err = os.Rename(f.Name(), filepath.Join(m.root, "state.json")); err != nil {
		return err
	}
	m.state = s
	return nil
}

func (m *geoManager) tryStart(scheduled bool) bool {
	m.mu.Lock()
	defer m.mu.Unlock()
	if m.running || m.ctx.Err() != nil {
		return false
	}
	if scheduled {
		if !m.state.Plan.Enabled {
			return false
		}
		next, err := time.Parse(time.RFC3339, m.state.Next)
		if err == nil && time.Now().Before(next) {
			return false
		}
	}
	m.running = true
	old := m.state
	m.wg.Go(func() { m.update(old) })
	return true
}

func (m *geoManager) update(old geoState) {
	ctx, cancel := context.WithTimeout(m.ctx, 6*time.Minute)
	defer cancel()
	candidate := old
	db, err := m.prepare(ctx, &candidate)
	m.mu.Lock()
	defer m.mu.Unlock()
	defer func() { m.running = false }()
	t := time.Now().UTC()
	candidate.Checked = t.Format(time.RFC3339)
	candidate.Next = candidate.Plan.next(t)
	candidate.Failed = false
	candidate.Message = "已是最新版本"
	if db != nil {
		candidate.Message = "已更新并生效"
		candidate.Updated = candidate.Checked
	}
	if err != nil {
		slog.Warn("IP database update failed", "error", err)
		candidate = old
		candidate.Failed = true
		candidate.Message = "更新失败，已保留原库。请检查网络、磁盘及服务日志"
		candidate.Checked = t.Format(time.RFC3339)
		candidate.Next = candidate.Plan.next(t)
	}
	if saveErr := m.save(candidate); saveErr != nil {
		slog.Warn("cannot persist IP database state", "error", saveErr)
		m.state.Failed = true
		m.state.Message = "无法保存更新，请检查上传目录写入权限"
		m.state.Checked = candidate.Checked
		m.state.Next = candidate.Next
		if db != nil {
			os.RemoveAll(filepath.Join(m.root, candidate.Directory))
		}
		return
	}
	if db != nil {
		m.current.Store(db)
		if old.Directory != "" {
			os.RemoveAll(filepath.Join(m.root, old.Directory))
		}
	}
}

func (m *geoManager) prepare(ctx context.Context, s *geoState) (db *regionDB, err error) {
	if err = os.MkdirAll(m.root, 0700); err != nil {
		return nil, err
	}
	dir, err := os.MkdirTemp(m.root, "release-")
	if err != nil {
		return nil, err
	}
	defer func() {
		if recovered := recover(); recovered != nil {
			db = nil
			err = fmt.Errorf("invalid IP database: %v", recovered)
		}
		if db == nil {
			os.RemoveAll(dir)
		}
	}()
	changed := false
	unchanged := []string{}
	for i, file := range geoFiles {
		target := filepath.Join(dir, file.name)
		req, err := http.NewRequestWithContext(ctx, "GET", file.base+file.name, nil)
		if err != nil {
			return nil, err
		}
		prev := s.Versions[i]
		if prev.ETag != "" {
			req.Header.Set("If-None-Match", prev.ETag)
		}
		res, err := m.client.Do(req)
		if err != nil {
			return nil, err
		}
		if res.StatusCode == http.StatusNotModified && prev.ETag != "" {
			res.Body.Close()
			unchanged = append(unchanged, file.name)
			continue
		}
		if res.StatusCode != 200 || res.ContentLength > maxGeoSize {
			res.Body.Close()
			return nil, fmt.Errorf("%s: HTTP %d or size exceeded", file.name, res.StatusCode)
		}
		f, err := os.Create(target)
		if err != nil {
			res.Body.Close()
			return nil, err
		}
		hash := sha256.New()
		n, err := io.Copy(io.MultiWriter(f, hash), io.LimitReader(res.Body, maxGeoSize+1))
		res.Body.Close()
		closeErr := f.Close()
		if err != nil || closeErr != nil || n > maxGeoSize || n < 1024 {
			return nil, fmt.Errorf("%s: incomplete or oversized file", file.name)
		}
		s.Versions[i].ETag = res.Header.Get("ETag")
		if fmt.Sprintf("%x", hash.Sum(nil)) != prev.Digest {
			changed = true
		}
	}
	if !changed {
		return nil, nil
	}
	source := m.builtin
	if s.Directory != "" {
		source = filepath.Join(m.root, s.Directory)
	}
	for _, name := range unchanged {
		data, err := os.ReadFile(filepath.Join(source, name))
		if err != nil {
			return nil, err
		}
		if err = os.WriteFile(filepath.Join(dir, name), data, 0600); err != nil {
			return nil, err
		}
	}
	candidate := loadRegions(dir)
	if err = validateGeo(candidate); err != nil {
		return nil, err
	}
	versions := geoVersions(dir, candidate)
	for i, v := range versions {
		if v.Digest == "" || v.Built < s.Versions[i].Built {
			return nil, fmt.Errorf("%s: missing or older version", v.Name)
		}
		versions[i].ETag = s.Versions[i].ETag
	}
	s.Versions = versions
	s.Directory = filepath.Base(dir)
	return &candidate, nil
}

func validateGeo(db regionDB) error {
	if db.country == nil || db.asn == nil || db.country.Metadata.DatabaseType != "GeoLite2-Country" || db.asn.Metadata.DatabaseType != "GeoLite2-ASN" {
		return errors.New("invalid MMDB type")
	}
	if err := db.country.Verify(); err != nil {
		return err
	}
	if err := db.asn.Verify(); err != nil {
		return err
	}
	for _, file := range []struct {
		data    []byte
		version *xdb.Version
	}{{db.v4, xdb.IPv4}, {db.v6, xdb.IPv6}} {
		h, err := xdb.NewHeader(file.data)
		if err != nil || h.IPVersion != file.version.Id || int(h.EndIndexPtr)+file.version.SegmentIndexSize > len(file.data) || h.StartIndexPtr >= h.EndIndexPtr {
			return errors.New("invalid XDB indexes")
		}
	}
	for _, addr := range []string{"114.114.114.114", "2400:3200::1"} {
		if db.lookupXDB(netip.MustParseAddr(addr)) == "" {
			return errors.New("XDB lookup failed")
		}
	}
	return nil
}

func geoStatus(r *request) (any, error) {
	m := &r.geo
	m.mu.Lock()
	defer m.mu.Unlock()
	return struct {
		geoState
		Running bool `json:"running"`
	}{m.state, m.running}, nil
}
func geoSchedule(r *request) (any, error) {
	var p geoPlan
	if err := r.bind(&p); err != nil {
		return nil, err
	}
	if p.Hour < 0 || p.Hour > 23 {
		return nil, bad("执行时间无效")
	}
	m := &r.geo
	m.mu.Lock()
	defer m.mu.Unlock()
	if m.running {
		return nil, fail(409, "正在更新，请稍后再保存")
	}
	s := m.state
	s.Plan = p
	s.Next = p.next(time.Now())
	if err := m.save(s); err != nil {
		return nil, fail(500, "无法保存计划，请检查上传目录写入权限")
	}
	return s, nil
}
func geoUpdate(r *request) (any, error) {
	if !r.geo.tryStart(false) {
		return nil, fail(409, "已有更新任务正在运行")
	}
	return geoStatus(r)
}
