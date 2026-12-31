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

func testDatabase(t *testing.T) *driver.Config {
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
	return cfg
}

func testApp(t *testing.T) *App {
	t.Helper()
	cfg := testDatabase(t)
	schema, err := os.ReadFile("../../migrations/全量/001_schema.sql")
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
	for _, table := range []string{"article_categories", "article_tag_names", "assistant_settings", "assistant_personas", "daily_views", "image_assets", "operation_logs"} {
		if _, err := setup.Exec("SELECT 1 FROM " + table + " LIMIT 0"); err != nil {
			t.Fatalf("incomplete full schema: %v", err)
		}
	}
	cache := miniredis.RunT(t)
	a, err := Open(Config{DSN: cfg.FormatDSN(), Redis: redis.Options{Addr: cache.Addr()}, UploadDir: t.TempDir(), AdminEmail: "admin@example.test", AdminPassword: "admin-test-pass", Secret: bytes.Repeat([]byte{1}, 64), Lifetime: 72 * time.Hour, Mail: mailConfig{Mock: true}})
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

func TestManageTags(t *testing.T) {
	a := testApp(t)
	guest := client{t, a.Router(), "", "tags"}
	admin := guest
	admin.token = guest.post("/auth/login", `{"username":"admin@example.test","password":"admin-test-pass"}`).(obj)["token"].(string)
	const path = "/admin/tags"
	guest.call("GET", path, "", 403)
	guest.call("POST", path, `{"name":"private"}`, 403)
	for _, name := range []string{" ", "x，y", strings.Repeat("a", 256)} {
		admin.call("POST", path, jsonString(obj{"name": name}), 400)
	}
	empty := admin.post(path, `{"name":" DeleteMe "}`).(obj)
	if empty["name"] != "DeleteMe" || len(guest.get("/meta/tags").([]any)) != 0 {
		t.Fatal(empty)
	}
	admin.call("DELETE", path+"/"+empty["id"].(string), "", 200)
	admin.post(path, `{"name":"Go"}`)
	admin.call("POST", path, `{"name":"go"}`, 409)
	post := func(names ...string) string {
		return admin.post("/articles", jsonString(obj{"title": "note", "summary": "note", "category": "test", "content": "text", "tags": names})).(obj)["id"].(string)
	}
	first := post("go", "Go", "Golang", "Web")
	second := post("Go")
	if names := guest.get("/articles/" + first).(obj)["tags"].([]any); len(names) != 3 {
		t.Fatal(names)
	}
	if err := a.db.Exec("DELETE FROM article_tag_names").Error; err != nil {
		t.Fatal(err)
	}
	for range 2 {
		if err := initTags(a.db); err != nil {
			t.Fatal(err)
		}
	}
	ids := map[string]string{}
	for _, row := range admin.get(path).([]any) {
		item := row.(obj)
		ids[item["name"].(string)] = item["id"].(string)
	}
	if len(ids) != 3 || ids["Go"] == "" {
		t.Fatal(ids)
	}
	source := path + "/" + ids["Go"]
	guest.call("PUT", source, `{"name":"Backend"}`, 403)
	guest.call("DELETE", source, "", 403)
	guest.get("/meta/tags")
	admin.call("PUT", source, `{"name":"Web"}`, 409)
	admin.call("PUT", source, `{"name":"Backend"}`, 200)
	if guest.get("/meta/tags").([]any)[0].(obj)["name"] != "Backend" {
		t.Fatal("stale tags")
	}
	if guest.get("/articles?tag=backend").(obj)["total"] != float64(2) {
		t.Fatal("rename")
	}
	admin.post("/admin/articles/"+second+"/reject", "")
	admin.call("DELETE", source, "", 409)
	admin.call("DELETE", source+"?moveTo="+ids["Go"], "", 400)
	admin.call("DELETE", source+"?moveTo=missing", "", 404)
	admin.call("DELETE", source+"?moveTo="+ids["Golang"], "", 200)
	if len(admin.get(path).([]any)) != 2 || guest.get("/articles?tag=backend").(obj)["total"] != float64(0) {
		t.Fatal("transfer failed")
	}
	if article := admin.get("/articles/" + second).(obj); article["status"] != "rejected" || article["tags"].([]any)[0] != "Golang" {
		t.Fatal(article)
	}
	var links int64
	if err := a.db.Table("article_tags").Where("article_id=?", first).Count(&links).Error; err != nil || links != 2 {
		t.Fatal(links, err)
	}
	if guest.get("/articles?tag=golang").(obj)["total"] != float64(1) {
		t.Fatal("visibility")
	}
}

func TestManageCategories(t *testing.T) {
	a := testApp(t)
	guest := client{t, a.Router(), "", "categories"}
	admin := guest
	admin.token = guest.post("/auth/login", `{"username":"admin@example.test","password":"admin-test-pass"}`).(obj)["token"].(string)
	const path = "/admin/categories"
	guest.call("GET", path, "", 403)
	guest.call("POST", path, `{"name":"test"}`, 403)
	admin.call("POST", path, `{"name":" "}`, 400)
	item := admin.post(path, `{"name":"  Go  "}`).(obj)
	if item["name"] != "Go" || len(guest.get("/meta/categories").([]any)) != 0 {
		t.Fatal("empty category must remain private")
	}
	admin.call("POST", path, `{"name":"go"}`, 409)
	note := admin.post("/articles", `{"title":"A","content":"test","summary":"a","category":"go","tags":["one"]}`).(obj)
	if note["category"] != "Go" {
		t.Fatal("expected managed spelling", note)
	}
	// Simulate an empty category table immediately after migration.
	if err := a.db.Exec("DELETE FROM article_categories").Error; err != nil {
		t.Fatal(err)
	}
	for range 2 {
		if err := initCategories(a.db); err != nil {
			t.Fatal(err)
		}
	}
	items := admin.get(path).([]any)
	if len(items) != 1 || items[0].(obj)["count"] != float64(1) {
		t.Fatal(items)
	}
	source := path + "/" + items[0].(obj)["id"].(string)
	to := admin.post(path, `{"name":"后端"}`).(obj)["id"].(string)
	guest.get("/meta/categories")
	guest.call("PUT", source, `{"name":"test"}`, 403)
	admin.call("PUT", source, `{"name":"后端"}`, 409)
	admin.call("PUT", source, `{"name":"开发"}`, 200)
	if guest.get("/meta/categories").([]any)[0].(obj)["name"] != "开发" {
		t.Fatal("stale category metadata")
	}
	admin.post("/admin/articles/"+note["id"].(string)+"/reject", "")
	guest.call("DELETE", source, "", 403)
	admin.call("DELETE", source, "", 409)
	admin.call("DELETE", source+"?moveTo=missing", "", 404)
	admin.call("DELETE", source+"?moveTo="+to, "", 200)
	if admin.get("/articles/" + note["id"].(string)).(obj)["category"] != "后端" {
		t.Fatal("lost rejected article")
	}
	empty := admin.post(path, `{"name":"空分类"}`).(obj)["id"].(string)
	admin.call("DELETE", path+"/"+empty, "", 200)
	if len(admin.get(path).([]any)) != 1 {
		t.Fatal("unexpected category list")
	}
	for _, name := range []string{"front-end", "frontend"} {
		admin.post("/articles", jsonString(obj{"title": "note", "content": "content", "summary": "summary", "category": name, "tags": []string{"post"}}))
	}
	if guest.get("/articles?category=frontend").(obj)["total"] != float64(1) {
		t.Fatal("exact category shadowed by legacy alias")
	}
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
	user.call("GET", "/auth/me", "", 403)
	user.token = guest.post("/auth/login", `{"username":"星星","password":"secret-b"}`).(obj)["token"].(string)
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
