package blog

import (
	"bytes"
	"database/sql"
	"encoding/json"
	"io"
	"mime/multipart"
	"net/http"
	"net/http/httptest"
	"net/textproto"
	"os"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/alicebob/miniredis/v2"
	driver "github.com/go-sql-driver/mysql"
	"github.com/google/uuid"
	"github.com/redis/go-redis/v9"
)

func testApp(t *testing.T) *App {
	t.Helper()
	dsn := os.Getenv("BLOG_TEST_MYSQL_DSN")
	if dsn == "" {
		t.Skip("set BLOG_TEST_MYSQL_DSN to a test MySQL server with CREATE DATABASE permission")
	}
	cfg, err := driver.ParseDSN(dsn)
	if err != nil {
		t.Fatal(err)
	}
	cfg.DBName = ""
	db, err := sql.Open("mysql", cfg.FormatDSN())
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { db.Close() })
	name := "blog_test_" + strings.ReplaceAll(uuid.NewString(), "-", "")
	if _, err = db.Exec("CREATE DATABASE " + name + " CHARACTER SET utf8mb4"); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() {
		if _, err := db.Exec("DROP DATABASE " + name); err != nil {
			t.Error(err)
		}
	})
	cfg.DBName = name
	cfg.ParseTime = true
	schema, err := os.ReadFile("../../migrations/001_schema.sql")
	if err != nil {
		t.Fatal(err)
	}
	setup, err := sql.Open("mysql", cfg.FormatDSN())
	if err != nil {
		t.Fatal(err)
	}
	defer setup.Close()
	for _, q := range strings.Split(string(schema), ";") {
		if strings.TrimSpace(q) != "" {
			if _, err := setup.Exec(q); err != nil {
				t.Fatal(err)
			}
		}
	}
	cache := miniredis.RunT(t)
	a, err := Open(Config{DSN: cfg.FormatDSN(), Redis: redis.Options{Addr: cache.Addr()}, UploadDir: t.TempDir(), AdminEmail: "admin@example.test", AdminPassword: "admin-test-pass", Secret: bytes.Repeat([]byte{1}, 64), Lifetime: time.Hour, Mail: mailConfig{Mock: true}})
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(a.Close)
	return a
}

type client struct {
	t              *testing.T
	h              http.Handler
	token, visitor string
}

type obj = map[string]any

func (c client) do(method, path string, body io.Reader, contentType string, status int) any {
	c.t.Helper()
	req := httptest.NewRequest(method, "/api"+path, body)
	req.Header.Set("Content-Type", contentType)
	req.Header.Set("X-Visitor-Id", c.visitor)
	if c.token != "" {
		req.Header.Set("Authorization", "Bearer "+c.token)
	}
	w := httptest.NewRecorder()
	c.h.ServeHTTP(w, req)
	var result struct {
		Code    int
		Message string
		Data    any
	}
	if err := json.Unmarshal(w.Body.Bytes(), &result); err != nil || w.Code != status || result.Code != status || result.Message == "" {
		c.t.Fatalf("%s %s expected %d, got %d %s", method, path, status, w.Code, w.Body)
	}
	return result.Data
}

func (c client) call(method, path, body string, status int) any {
	c.t.Helper()
	return c.do(method, path, strings.NewReader(body), "application/json", status)
}

func (c client) get(path string) any        { c.t.Helper(); return c.call("GET", path, "", 200) }
func (c client) post(path, body string) any { c.t.Helper(); return c.call("POST", path, body, 200) }
func (c client) upload(file []byte, status int) any {
	c.t.Helper()
	var buf bytes.Buffer
	m := multipart.NewWriter(&buf)
	w, err := m.CreatePart(textproto.MIMEHeader{"Content-Disposition": {`form-data; name="file"; filename="v.mp4"`}, "Content-Type": {"video/mp4"}})
	if err != nil {
		c.t.Fatal(err)
	}
	w.Write(file)
	m.Close()
	return c.do("POST", "/upload/video", &buf, m.FormDataContentType(), status)
}

func TestAPI(t *testing.T) {
	a := testApp(t)
	guest := client{t, a.Router(), "", "v-1"}
	admin := guest
	admin.token = guest.post("/auth/login", `{"username":"admin@example.test","password":"admin-test-pass"}`).(obj)["token"].(string)
	if guest.get("/blogger/profile").(obj)["id"] != admin.get("/auth/me").(obj)["id"] {
		t.Fatal("wrong blogger")
	}
	email := `{"email":"user@example.test"}`
	auth := func(scene, pass string) string {
		v := guest.post("/auth/"+scene+"/code", email).(obj)
		if v["delivery"] != "mock" {
			t.Fatal(v)
		}
		return jsonString(obj{"email": "user@example.test", "code": v["debugCode"], "password": pass})
	}
	user := guest
	user.token = guest.post("/auth/register", auth("register", "secret-a")).(obj)["token"].(string)
	updated := user.call("PUT", "/auth/me", `{"name":"星星","bio":"测试","socials":{"github":"abc"}}`, 200).(obj)
	if updated["name"] != "星星" || updated["socials"].(obj)["email"] != "user@example.test" {
		t.Fatal(updated)
	}
	reset := auth("password", "secret-b")
	guest.post("/auth/password/reset", reset)
	guest.call("POST", "/auth/password/reset", reset, 400)
	guest.call("POST", "/auth/login", `{"username":"星星","password":"secret-a"}`, 401)
	guest.post("/auth/login", `{"username":"星星","password":"secret-b"}`)
	user.call("GET", "/admin/settings", "", 403)
	guest.call("POST", "/articles", "{}", 403)
	user.call("POST", "/articles", "{}", 403)
	admin.get("/admin/settings")
	admin.call("PUT", "/admin/settings", `{"enableUserEdit":true}`, 200)
	if guest.get("/site/settings").(obj)["enableGuestbook"] != false {
		t.Fatal("BIT(1) read")
	}
	guest.call("POST", "/guestbook/messages", `{"content":"closed"}`, 403)
	admin.call("PUT", "/admin/settings", `{"enableGuestbook":true,"enableSocials":true}`, 200)
	guest.post("/guestbook/messages", `{"content":"hello"}`)
	if len(guest.get("/guestbook/messages").([]any)) != 1 {
		t.Fatal("guestbook")
	}
	article := admin.post("/articles", `{"title":"Go","summary":"100%_literal","content":"Needle","category":"Front-End","tags":["React","React","Go"]}`).(obj)
	id := article["id"].(string)
	path := "/articles/" + id
	if len(guest.get("/meta/tags").([]any)) != 2 || len(guest.get("/meta/categories").([]any)) != 1 {
		t.Fatal("meta counts")
	}
	for _, q := range []string{"category=frontend&tag=react", "keyword=%25_", "keyword=needle", "page=0&pageSize=0"} {
		if guest.get("/articles?" + q).(obj)["total"] != float64(1) {
			t.Fatal(q)
		}
	}
	if len(guest.get("/articles?page=2147483647&pageSize=2147483647").(obj)["list"].([]any)) != 0 {
		t.Fatal("page overflow")
	}
	if len(admin.get("/admin/articles?keyword=go").([]any)) != 1 {
		t.Fatal("review")
	}
	admin.post("/admin"+path+"/reject", "")
	guest.call("GET", path, "", 404)
	if len(guest.get("/meta/tags").([]any)) != 0 {
		t.Fatal("stale cache")
	}
	admin.post("/admin"+path+"/approve", "")
	guest.post(path+"/like", "")
	guest.post(path+"/favorite", "")
	detail := guest.get(path).(obj)
	if detail["views"] != float64(1) || detail["isLiked"] != true || detail["favorited"] != true {
		t.Fatal(detail)
	}
	if user.get(path).(obj)["isLiked"] != false {
		t.Fatal("actor isolation")
	}
	if guest.post(path+"/like", "").(obj)["likes"] != float64(0) {
		t.Fatal("toggle")
	}
	thread := path + "/comments"
	parent := guest.post(thread, `{"content":"hi"}`).(obj)["id"].(string)
	user.post(thread, jsonString(obj{"content": "reply", "parentId": parent}))
	if len(guest.get(thread).([]any)[0].(obj)["replies"].([]any)) != 1 {
		t.Fatal("replies")
	}
	c := "/comments/" + parent
	guest.post(c+"/like", "")
	user.post(c+"/report", "")
	user.post(c+"/report", "")
	var reports int64
	if err := a.db.Table("comment_reports").Where("comment_id=?", parent).Count(&reports).Error; err != nil || reports != 1 {
		t.Fatal("duplicate report", reports, err)
	}
	user.call("DELETE", c, "", 403)
	guest.call("DELETE", c, "", 200)
	if len(guest.get(thread).([]any)) != 0 {
		t.Fatal("thread cleanup")
	}
	guest.upload(nil, 403)
	user.upload(nil, 403)
	admin.upload([]byte("not mp4"), 400)
	file := []byte("\x00\x00\x00\x10ftypisom0000")
	asset := admin.upload(file, 200).(obj)
	req := httptest.NewRequest("GET", asset["url"].(string), nil)
	req.Header.Set("Range", "bytes=4-7")
	w := httptest.NewRecorder()
	guest.h.ServeHTTP(w, req)
	if w.Code != 206 || w.Body.String() != "ftyp" {
		t.Fatal("range request", w.Code)
	}
	video := "/videos/" + asset["videoKey"].(string)
	guest.post(video+"/danmaku", `{"text":"弹幕","mode":0,"time":1.25,"border":true,"style":{"opacity":0.8}}`)
	b := guest.get(video + "/danmaku").([]any)[0].(obj)
	if b["border"] != true || b["user"].(obj)["anonymous"] != true || b["time"] != 1.25 {
		t.Fatal(b)
	}
	for _, event := range []string{"play", "pause", "play"} {
		guest.post(video+"/events", jsonString(obj{"event": event, "viewerId": "v", "at": 123}))
	}
	stats := guest.get("/analytics/videos").([]any)[0].(obj)
	if stats["events"] != float64(3) || stats["plays"] != float64(2) || stats["uniqueViewers"] != float64(1) {
		t.Fatal(stats)
	}
	user.post("/auth/logout", "")
	user.call("GET", "/auth/me", "", 403)

	var wg sync.WaitGroup
	for range 10 {
		wg.Go(func() {
			for _, op := range []struct{ method, route string }{{"GET", path}, {"POST", path + "/like"}} {
				req := httptest.NewRequest(op.method, "/api"+op.route, nil)
				req.Header.Set("X-Visitor-Id", guest.visitor)
				rec := httptest.NewRecorder()
				guest.h.ServeHTTP(rec, req)
				if rec.Code != 200 {
					t.Errorf("concurrent %s: %d %s", op.route, rec.Code, rec.Body)
				}
			}
		})
	}
	wg.Wait()
	result := guest.get(path).(obj)
	if result["views"] != float64(13) || result["likes"] != float64(0) {
		t.Fatal(result)
	}
}
