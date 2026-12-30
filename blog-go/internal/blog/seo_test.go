package blog

import (
	"net/http/httptest"
	"net/netip"
	"strings"
	"testing"
)

func TestSeoCenter(t *testing.T) {
	a := testApp(t)
	a.cfg.IndexFile = "../../../blog-front/index.html"
	h := a.Router()
	c := client{t, h, "", "seo"}
	for _, path := range []string{"/admin/seo", "/admin/seo/links"} {
		c.call("GET", path, "", 403)
	}
	c.call("PUT", "/admin/seo", "{}", 403)
	c.token = c.post("/auth/login", `{"username":"admin@example.test","password":"admin-test-pass"}`).(obj)["token"].(string)
	id := c.post("/articles", `{"title":"SEO","summary":"Demo","content":"[missing](/?page=article&id=missing)","category":"go","tags":["one"]}`).(obj)["id"].(string)
	settings := seoSettings{Title: "测试 & 星夜", Description: "站点介绍", Google: "test-1", Bing: "ms", Baidu: "bd", Keywords: "Go", Origin: "https://new.example", Previous: "https://old.example"}
	c.call("PUT", "/admin/seo", jsonString(settings), 200)
	settings.Google = "<script>"
	c.call("PUT", "/admin/seo", jsonString(settings), 400)
	get := func(path, agent, ref string) *httptest.ResponseRecorder {
		req := httptest.NewRequest("GET", path, nil)
		req.Header.Set("User-Agent", agent)
		req.Header.Set("Referer", ref)
		w := httptest.NewRecorder()
		h.ServeHTTP(w, req)
		return w
	}
	home := get("/", "Googlebot", "").Body.String()
	for _, s := range []string{"测试 &amp; 星夜", "站点介绍", "google-site-verification", "msvalidate.01", "baidu-site-verification", `name="keywords"`, "https://new.example/"} {
		if !strings.Contains(home, s) {
			t.Fatal(s, home)
		}
	}
	get("/", "browser", "https://www.baidu.com/s?q=abc")
	get("/", "browser", "https://notbaidu.com/")
	w := get(articleURL("https://old.example", id), "", "")
	if w.Code != 301 || w.Header().Get("Location") != articleURL(settings.Origin, id) {
		t.Fatal(w.Code, w.Header())
	}
	if w := get("https://old.example/?page=admin&tab=seo", "", ""); w.Code != 200 {
		t.Fatal("admin redirected", w.Code)
	}
	data := c.get("/admin/seo?days=7").(obj)
	if len(data["counts"].([]any)) != 2 || len(data["posts"].([]any)) != 1 {
		t.Fatal(data)
	}
	report := c.get("/admin/seo/links?id=" + id).(obj)
	if report["results"].([]any)[0].(obj)["status"] != "broken" {
		t.Fatal(report)
	}
}

func TestSeoLinkFiltering(t *testing.T) {
	for _, ip := range []string{"127.0.0.1", "100.64.5.2", "169.254.169.254", "::1", "::ffff:192.168.1.1", "fd00::1"} {
		if publicAddress(netip.MustParseAddr(ip)) {
			t.Fatal(ip)
		}
	}
	links := articleLinks(article{Content: "[a](/x) ![b](/x#img) [c](mailto:test) <https://example.org> `[d](/fake)`"}, seoSettings{Origin: "https://example.com"})
	if len(links) != 2 || links[0] != "https://example.com/x" {
		t.Fatal(links)
	}
}
