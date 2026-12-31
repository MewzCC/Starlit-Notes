package blog

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func TestAssistantArticleSelection(t *testing.T) {
	for q, topic := range map[string]string{"最新文章": "", "最近发布的文章有哪些？": "", "最新的文章是哪一篇？": "", "能不能给我推荐几篇文章": "", "推荐一篇关于 Go 的文章": "Go", "推荐前端开发相关文章": "前端开发", "再推荐一篇": "", "换一篇": "", "给我推荐一下类似的文章": ""} {
		s := selectArticles(q)
		if !s.list || s.topic != topic {
			t.Errorf("%q => %#v", q, s)
		}
	}
	for _, q := range []string{"如何做推荐系统", "总结这篇", "讲讲 BM25"} {
		if selectArticles(q).list {
			t.Error(q)
		}
	}
}

func TestAssistantArticleCards(t *testing.T) {
	a := testApp(t)
	guest := client{t, a.Router(), "", "test"}
	admin := guest
	admin.token = guest.post("/auth/login", `{"username":"admin@example.test","password":"admin-test-pass"}`).(obj)["token"].(string)
	add := func(title, body, stamp string) string {
		id := admin.post("/articles", jsonString(obj{"title": title, "summary": "摘要", "content": body, "category": "专栏", "tags": []string{"分享"}, "cover": "/notes/1.webp"})).(obj)["id"].(string)
		if err := a.db.Exec("UPDATE articles SET publish_date=? WHERE id=?", stamp, id).Error; err != nil {
			t.Fatal(err)
		}
		return id
	}
	newest := add("最新随笔", "春日旅行", "2026-12-30 17:15:00")
	older := add("Git 指南", strings.Repeat("git branch\n", 200), "2026-12-30 09:15:00")
	excluded := add("不能推荐", "git", "2026-12-31 03:00:00")
	admin.post("/admin/knowledge/documents", jsonString(obj{"id": excluded, "kind": "article", "enabled": false}))
	admin.post("/admin/knowledge/documents", jsonString(obj{"title": "Git 常见问题", "content": "git", "kind": "faq", "enabled": true}))
	admin.post("/admin/knowledge/sync", `{"force":true}`)
	ask := func(q string, ids ...string) obj {
		return guest.post("/assistant/chat", jsonString(obj{"knowledge": true, "question": q, "sources": ids})).(obj)
	}
	model := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		var p struct{ Messages []chatMessage }
		if err := json.NewDecoder(r.Body).Decode(&p); err != nil {
			t.Error(err)
		}
		prompt := jsonString(p.Messages)
		if !strings.Contains(prompt, "2026-12-30T17:15:00+08:00") || strings.Contains(prompt, "/notes/1.webp") || strings.Contains(prompt, "不能推荐") {
			t.Error("model did not receive the correct article metadata", prompt)
		}
		w.Write([]byte(`{"choices":[{"message":{"content":"Git [1]"}}]}`))
	}))
	defer model.Close()
	a.cfg.Assistant = assistantConfig{URL: model.URL, Model: "demo"}
	reply := ask("最新文章")
	refs := reply["references"].([]any)
	if len(refs) != 2 || refs[0].(obj)["id"] != newest || refs[1].(obj)["id"] != older || !strings.Contains(reply["answer"].(string), "2026-12-31 01:15") {
		t.Fatal(reply)
	}
	if first := refs[0].(obj); first["cover"] != "/notes/1.webp" || first["category"] != "专栏" || first["publishDate"] != "2026-12-31T01:15:00+08:00" {
		t.Fatal(first)
	}
	if v := ask("最新文章的发布时间", newest); !strings.Contains(v["answer"].(string), "2026-12-31 01:15") {
		t.Fatal(v)
	}
	topic := ask("推荐关于 Git 的文章")
	if v := topic["references"].([]any); len(v) != 1 || v[0].(obj)["id"] != older {
		t.Fatal(topic)
	}
	if v := ask("换一篇", newest)["references"].([]any); len(v) != 1 || v[0].(obj)["id"] != older {
		t.Fatal(v)
	}
	if v := ask("这篇什么时候发布的？", older); !strings.Contains(v["answer"].(string), "2026-12-30 17:15") {
		t.Fatal(v)
	}
	req := httptest.NewRequest("POST", "/api/assistant/chat", strings.NewReader(`{"question":"最新文章","stream":true,"knowledge":true}`))
	w := httptest.NewRecorder()
	a.Router().ServeHTTP(w, req)
	if !strings.Contains(w.Body.String(), `"publishDate":"2026-12-31T01:15:00+08:00"`) || !strings.Contains(w.Body.String(), "[DONE]") {
		t.Fatal(w.Body.String())
	}
}
