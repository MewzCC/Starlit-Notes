package blog

import (
	"bytes"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"github.com/gin-gonic/gin"
	driver "github.com/go-sql-driver/mysql"
	"github.com/golang-jwt/jwt/v5"
)

func TestEnvConfiguration(t *testing.T) {
	path := filepath.Join(t.TempDir(), ".env")
	const input = "\ufeff# comment\r\nMYSQL_PASSWORD='p$word #123=abc'\r\nUPLOAD_DIR=D:\\images\\uploads\r\n"
	if err := os.WriteFile(path, []byte(input), 0600); err != nil {
		t.Fatal(err)
	}
	v, err := readEnv(path)
	if err != nil || v["MYSQL_PASSWORD"] != "p$word #123=abc" || v["UPLOAD_DIR"] != `D:\images\uploads` {
		t.Fatal(v, err)
	}
	s, err := mysqlDSN("mysql://127.0.0.1:3306/blog", "demo", v["MYSQL_PASSWORD"])
	if err != nil {
		t.Fatal(err)
	}
	d, err := driver.ParseDSN(s)
	if err != nil || d.Addr != "127.0.0.1:3306" || d.DBName != "blog" || !d.ParseTime || d.Passwd != v["MYSQL_PASSWORD"] || d.TLSConfig != "" {
		t.Fatal("DSN conversion failed", err)
	}
	if s, err := mysqlDSN("mysql://db.example.test/blog?tls=true", "demo", "secret"); err != nil {
		t.Fatal(err)
	} else if d, err := driver.ParseDSN(s); err != nil || d.Addr != "db.example.test:3306" || d.TLSConfig != "true" {
		t.Fatal("TLS option failed", err)
	}
	if _, err := mysqlDSN("mysql://127.0.0.1", "user", ""); err == nil {
		t.Fatal("missing DB accepted")
	}
}

func TestTokenFormats(t *testing.T) {
	for n, m := range map[int]*jwt.SigningMethodHMAC{32: jwt.SigningMethodHS256, 48: jwt.SigningMethodHS384, 64: jwt.SigningMethodHS512} {
		key := bytes.Repeat([]byte("k"), n)
		r := request{App: &App{cfg: Config{Secret: key}}}
		if signingMethod(key) != m {
			t.Fatal("wrong algorithm", n)
		}
		for _, lifetime := range []time.Duration{time.Hour, -time.Hour} {
			token, err := jwt.NewWithClaims(m, jwt.MapClaims{"sub": "user-id", "email": "user@example.test", "roles": []string{"user"}, "exp": time.Now().Add(lifetime).Unix()}).SignedString(key)
			if err != nil {
				t.Fatal(err)
			}
			_, err = r.parse(token)
			if (err == nil) != (lifetime > 0) {
				t.Fatal("expiration", m.Alg(), err)
			}
		}
	}
}

func TestVideoSignatures(t *testing.T) {
	for _, c := range []struct {
		ext, header string
		ok          bool
	}{
		{".mp4", "\x00\x00\x00\x10ftypisom0000", true},
		{".mp4", "\x00\x00\x00\xffftypisom0000", false},
		{".mp4", "\x00\x00\x00\x10ftypheic0000", false},
		{".webm", "\x1a\x45\xdf\xa3\x42\x82\x84webm", true},
		{".webm", "\x1a\x45\xdf\xa3webm", false},
		{".mp4", "", false},
	} {
		if validVideo(c.ext, []byte(c.header), int64(len(c.header))) != c.ok {
			t.Errorf("unexpected %q result for %q", c.ext, c.header)
		}
	}
}

func TestRoutesAndCORS(t *testing.T) {
	gin.SetMode(gin.TestMode)
	g := (&App{}).Router()
	if len(g.Routes()) != 59+2+5*2 {
		t.Fatal("expected 59 API routes plus GET and HEAD for uploads and five public pages/feeds")
	}
	req := httptest.NewRequest("OPTIONS", "/api/articles", nil)
	w := httptest.NewRecorder()
	g.ServeHTTP(w, req)
	if w.Code != 204 || w.Header().Get("Access-Control-Allow-Origin") != "*" {
		t.Fatal(w.Code)
	}
}

func TestRedisDatabase(t *testing.T) {
	path := filepath.Join(t.TempDir(), ".env")
	if err := os.WriteFile(path, nil, 0600); err != nil {
		t.Fatal(err)
	}
	t.Setenv("BLOG_ENV_FILE", path)
	t.Setenv("MYSQL_URL", "mysql://localhost/blog")
	t.Setenv("JWT_SECRET", strings.Repeat("A", 64))
	t.Setenv("JWT_EXPIRATION_HOURS", "72")
	for input, expected := range map[string]int{"": 0, "15": 15, "-1": -1, "unknown": -1} {
		t.Setenv("REDIS_DB", input)
		cfg, err := LoadConfig()
		if expected < 0 {
			if err == nil {
				t.Errorf("accepted invalid redis db %q", input)
			}
		} else if err != nil || cfg.Redis.DB != expected {
			t.Errorf("redis db %q got %d (%v)", input, cfg.Redis.DB, err)
		}
	}
}
