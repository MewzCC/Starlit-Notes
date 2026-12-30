package blog

import (
	"io"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"
)

func TestGeoPlan(t *testing.T) {
	mon := time.Date(2026, 1, 5, 2, 30, 0, 0, time.FixedZone("UTC+8", 28800))
	p := geoPlan{Enabled: true, Weekly: true, Hour: 3}
	if got := p.next(mon); got != "2026-01-04T19:00:00Z" {
		t.Fatal(got)
	}
	if got := p.next(mon.Add(time.Hour)); got != "2026-01-11T19:00:00Z" {
		t.Fatal(got)
	}
	p.Weekly = false
	if got := p.next(mon.Add(time.Hour)); got != "2026-01-05T19:00:00Z" {
		t.Fatal(got)
	}
	p.Enabled = false
	if p.next(mon) != "" {
		t.Fatal("disabled schedule")
	}
}

func TestIPDBAdmin(t *testing.T) {
	a := testApp(t)
	c := client{t, a.Router(), "", "geo"}
	c.call("GET", "/admin/ipdb", "", 403)
	c.call("PUT", "/admin/ipdb", "{}", 403)
	c.call("POST", "/admin/ipdb/update", "{}", 403)
	c.token = c.post("/auth/login", `{"username":"admin@example.test","password":"admin-test-pass"}`).(obj)["token"].(string)
	c.call("PUT", "/admin/ipdb", `{"enabled":true,"hour":24}`, 400)
	c.call("PUT", "/admin/ipdb", `{"enabled":true,"hour":10,"weekly":true}`, 200)
	state := c.get("/admin/ipdb").(obj)
	if state["next"] == "" || len(state["versions"].([]any)) != 4 || state["plan"].(obj)["weekly"] != true {
		t.Fatal(state)
	}
}

type geoTransport func(*http.Request) (*http.Response, error)

func (fn geoTransport) RoundTrip(req *http.Request) (*http.Response, error) { return fn(req) }

func waitGeo(t *testing.T, m *geoManager) geoState {
	t.Helper()
	for deadline := time.Now().Add(3 * time.Minute); time.Now().Before(deadline); {
		m.mu.Lock()
		s, running := m.state, m.running
		m.mu.Unlock()
		if !running {
			return s
		}
		time.Sleep(25 * time.Millisecond)
	}
	t.Fatal("timeout")
	return geoState{}
}

func TestGeoRefresh(t *testing.T) {
	dir := os.Getenv("BLOG_TEST_MMDB_DIR")
	live := os.Getenv("BLOG_TEST_LIVE_IPDB") == "1"
	if dir == "" && !live {
		t.Skip("set BLOG_TEST_MMDB_DIR to the directory containing both MMDB files")
	}
	cfg := Config{UploadDir: t.TempDir()}
	var m geoManager
	m.start(cfg)
	defer m.stop()
	if !live {
		m.client.Transport = geoTransport(func(req *http.Request) (*http.Response, error) {
			name := filepath.Base(req.URL.Path)
			root := dir
			if strings.HasSuffix(name, ".xdb") {
				root = "../.."
			}
			f, err := os.Open(filepath.Join(root, name))
			if err != nil {
				return nil, err
			}
			return &http.Response{StatusCode: 200, Body: f, Header: http.Header{"Etag": {"v1"}}}, nil
		})
	}
	if !m.tryStart(false) || m.tryStart(false) {
		t.Fatal("single update only")
	}
	s := waitGeo(t, &m)
	t.Log(s.Message, s.Updated)
	for _, v := range s.Versions {
		t.Log(v.Name, v.Built)
	}
	if s.Failed || s.Updated == "" || m.current.Load().locate("94.177.131.79") == "未知" {
		t.Fatal(s)
	}
	m.stop()
	var restored geoManager
	restored.start(cfg)
	defer restored.stop()
	if restored.state.Updated != s.Updated || restored.current.Load().country == nil {
		t.Fatal("restart lost update")
	}
	if !live {
		restored.client.Transport = geoTransport(func(req *http.Request) (*http.Response, error) {
			if req.Header.Get("If-None-Match") != "v1" {
				t.Error("missing conditional request")
			}
			return &http.Response{StatusCode: http.StatusNotModified, Body: http.NoBody}, nil
		})
		restored.tryStart(false)
		unchanged := waitGeo(t, &restored)
		if unchanged.Failed || unchanged.Updated != s.Updated || unchanged.Message != "已是最新版本" {
			t.Fatal(unchanged)
		}
	}
	restored.client.Transport = geoTransport(func(req *http.Request) (*http.Response, error) {
		return &http.Response{StatusCode: 200, Body: io.NopCloser(strings.NewReader("invalid"))}, nil
	})
	restored.mu.Lock()
	restored.state.Plan.Enabled = true
	restored.state.Next = "2020-01-01T00:00:00Z"
	restored.mu.Unlock()
	if !restored.tryStart(true) {
		t.Fatal("missed schedule")
	}
	failed := waitGeo(t, &restored)
	if !failed.Failed || failed.Updated != s.Updated || failed.Directory != s.Directory || restored.tryStart(true) {
		t.Fatal(failed)
	}
}
