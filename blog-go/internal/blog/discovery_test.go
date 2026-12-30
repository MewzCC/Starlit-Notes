package blog

import (
	"encoding/json"
	"encoding/xml"
	"net/http/httptest"
	"os"
	"strings"
	"testing"
)

func TestPublicHead(t *testing.T) {
	for _, s := range []string{"https://bad.test/path", "https://someone@example.com", "javascript:bad", "https://localhost?q=1"} {
		if validOrigin(s) {
			t.Fatal(s)
		}
	}
	row := article{Title: "</script><script>alert(1)</script>", Content: "<img src=x>"}
	p := publicPage{Title: row.Title, Article: &row, URL: "https://example.com/?page=article&id=1"}
	raw, err := os.ReadFile("../../../blog-front/index.html")
	if err != nil {
		t.Fatal(err)
	}
	out, err := p.render(string(raw))
	if err != nil || strings.Contains(out, row.Title) || strings.Contains(out, row.Content) || !strings.Contains(out, "&lt;img src=x&gt;") {
		t.Fatal(err, out)
	}
	_, ld, _ := strings.Cut(out, `<script type="application/ld+json">`)
	ld, _, _ = strings.Cut(ld, "</script>")
	if !json.Valid([]byte(ld)) {
		t.Fatal(ld)
	}
	p = publicPage{URL: "https://example.test", Home: []homeCard{{Title: row.Title, Cover: "/notes/2.webp"}}}
	out, err = p.render(string(raw))
	_, feed, found := strings.Cut(out, `<script id="home-feed" type="application/json">`)
	feed, _, _ = strings.Cut(feed, "</script>")
	var cards []homeCard
	if err != nil || !found || strings.Contains(out, row.Title) || json.Unmarshal([]byte(feed), &cards) != nil || len(cards) != 1 || cards[0].Title != row.Title {
		t.Fatal("unsafe or invalid home feed", err)
	}
}

func TestDiscovery(t *testing.T) {
	a := testApp(t)
	a.cfg.PublicURL = "https://notes.example"
	a.cfg.IndexFile = "../../../blog-front/index.html"
	server := a.Router()
	admin := client{t, server, "", "discovery"}
	admin.token = admin.post("/auth/login", `{"username":"admin@example.test","password":"admin-test-pass"}`).(obj)["token"].(string)
	id := admin.post("/articles", `{"title":"Go & RSS","content":"public text","summary":"a < b","category":"go","tags":["one"]}`).(obj)["id"].(string)
	get := func(path string, status int) string {
		w := httptest.NewRecorder()
		server.ServeHTTP(w, httptest.NewRequest("GET", path, nil))
		if w.Code != status {
			t.Fatalf("%s: %d %s", path, w.Code, w.Body.String())
		}
		return w.Body.String()
	}
	path := "/?page=article&id=" + id
	if home := get("/", 200); !strings.Contains(home, `id="home-feed"`) || !strings.Contains(home, defaultCover(id)) || strings.Contains(home, "admin@example.test") {
		t.Fatal("missing or private home metadata")
	}
	if !strings.Contains(get("/", 200), "Go &amp; RSS") || !strings.Contains(get(path, 200), "public text") || !strings.Contains(get("/robots.txt", 200), a.cfg.PublicURL+"/sitemap.xml") {
		t.Fatal("missing public content")
	}
	var feed rssFeed
	if err := xml.Unmarshal([]byte(get("/rss.xml", 200)), &feed); err != nil || len(feed.Items) != 1 || feed.Items[0].Link != a.cfg.PublicURL+path || feed.Items[0].ID.Value != id {
		t.Fatal(err, feed)
	}
	var sm sitemap
	if err := xml.Unmarshal([]byte(get("/sitemap.xml", 200)), &sm); err != nil || len(sm.URLs) != 2 || sm.URLs[1].Location != feed.Items[0].Link {
		t.Fatal(err, sm)
	}
	a.cfg.PublicURL = "https://new.example"
	if !strings.Contains(get("/rss.xml", 200), a.cfg.PublicURL+"/?page=article&amp;id="+id) {
		t.Fatal("domain change")
	}
	if result := a.db.Exec("UPDATE articles SET status='REJECTED' WHERE id=? AND views=0", id); result.RowsAffected != 1 {
		t.Fatal("unexpected view count", result.Error)
	}
	for _, endpoint := range []string{"/", "/rss.xml", "/sitemap.xml"} {
		if strings.Contains(get(endpoint, 200), id) {
			t.Fatal(endpoint)
		}
	}
	if strings.Contains(get(path, 404), "public text") {
		t.Fatal("article leaked")
	}
}
