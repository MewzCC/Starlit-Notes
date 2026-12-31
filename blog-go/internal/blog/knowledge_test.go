package blog

import (
	"maps"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"myblog/migrations"
)

func TestKnowledgeMigration(t *testing.T) {
	db := migrationDatabase(t)
	if err := migrations.Run(t.Context(), db.dsn, "up"); err != nil {
		t.Fatal(err)
	}
	want := db.schema(t)
	db.exec(t, "DROP TABLE knowledge_documents,knowledge_exclusions,knowledge_daily,knowledge_settings; DELETE FROM goose_db_version WHERE version_id>=13; INSERT INTO site_settings VALUES (123,1,0,1)")
	for range 2 {
		if err := migrations.Run(t.Context(), db.dsn, "up"); err != nil {
			t.Fatal(err)
		}
	}
	if !maps.Equal(want, db.schema(t)) {
		t.Fatal("schema mismatch on upgrade from 012")
	}
	var n int
	if err := db.QueryRow("SELECT count(*) FROM site_settings WHERE id=123").Scan(&n); err != nil || n != 1 {
		t.Fatal("lost settings", err)
	}
}
func TestKnowledgeLifecycle(t *testing.T) {
	a := testApp(t)
	guest := client{t, a.Router(), "", "test"}
	admin := guest
	admin.token = guest.post("/auth/login", `{"username":"admin@example.test","password":"admin-test-pass"}`).(obj)["token"].(string)
	const path = "/admin/knowledge"
	const docs = path + "/documents"
	guest.call("GET", path, "", 403)
	guest.call("POST", docs, "{}", 403)
	guest.call("PUT", path+"/settings", "{}", 403)
	admin.call("PUT", path+"/settings", "{}", 400)
	add := func(title, body string) string {
		return admin.post("/articles", jsonString(obj{"title": title, "summary": "前言", "content": body, "category": "教程", "tags": []string{"系统"}})).(obj)["id"].(string)
	}
	id := add("组网教程", strings.Repeat("欢迎阅读。", 800)+"\n\n## 收尾\n\nTailscale 完成星际互联。")
	search := func(q string) string { return jsonString(admin.post(path+"/search", jsonString(obj{"question": q}))) }
	ask := func(q string) string {
		return jsonString(guest.post("/assistant/chat", jsonString(obj{"question": q, "knowledge": true})))
	}
	if res := search("异地组网"); !strings.Contains(res, "星际互联") || !strings.Contains(res, "收尾") {
		t.Fatal(res)
	}
	if res := ask("星际互联"); !strings.Contains(res, "Tailscale") || !strings.Contains(res, "原文摘录") {
		t.Fatal(res)
	}
	if res := jsonString(admin.get(path)); !strings.Contains(res, `"hits":1`) || !strings.Contains(res, id) {
		t.Fatal(res)
	}
	stale := a.kb.current.Load()
	admin.post(docs, jsonString(obj{"id": id, "kind": "article", "enabled": false}))
	if res := ask("星际互联"); strings.Contains(res, "Tailscale") {
		t.Fatal(res)
	}
	r := request{App: a, db: a.db, ctx: t.Context()}
	if refs, err := r.retrieve(stale, "Tailscale", id, nil); err != nil || len(refs) > 0 {
		t.Fatal("stale excerpt", refs, err)
	}
	admin.post(docs, jsonString(obj{"id": id, "kind": "article", "enabled": true}))
	if res := search("星际互联"); !strings.Contains(res, id) {
		t.Fatal(res)
	}
	admin.post("/admin/articles/"+id+"/unpublish", "")
	if res := search("星际互联"); strings.Contains(res, id) {
		t.Fatal(res)
	}
	doc := obj{"title": "订阅方式", "content": "使用星光信箱", "kind": "faq", "enabled": false}
	custom := admin.post(docs, jsonString(doc)).(obj)["id"].(string)
	if res := ask("星光信箱"); strings.Contains(res, "订阅方式") {
		t.Fatal(res)
	}
	if !strings.Contains(jsonString(admin.get(docs+"/"+custom)), "星光信箱") {
		t.Fatal("missing preview")
	}
	doc["id"] = custom
	doc["enabled"] = true
	admin.post(docs, jsonString(doc))
	admin.post(path+"/sync", `{"force":true}`)
	if res := ask("订阅方式"); !strings.Contains(res, "星光信箱") {
		t.Fatal(res)
	}
	settings := defaultKnowledge
	settings.Size = 300
	settings.Synonyms = "newsletter,订阅方式"
	admin.call("PUT", path+"/settings", jsonString(settings), 200)
	if res := search("newsletter"); !strings.Contains(res, custom) {
		t.Fatal(res)
	}
	req := httptest.NewRequest("POST", "/api/assistant/chat", strings.NewReader(`{"question":"newsletter","knowledge":true,"stream":true}`))
	w := httptest.NewRecorder()
	a.Router().ServeHTTP(w, req)
	if !strings.Contains(w.Body.String(), `data: {"references":[`) || !strings.Contains(w.Body.String(), "data: [DONE]") {
		t.Fatal(w.Body.String())
	}
	settings.Rewrite = true
	admin.call("PUT", path+"/settings", jsonString(settings), 200)
	model := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		w.Write([]byte(`{"choices":[{"message":{"content":"newsletter"}}]}`))
	}))
	defer model.Close()
	a.cfg.Assistant = assistantConfig{URL: model.URL, Model: "test"}
	if res := search("unknownterm"); !strings.Contains(res, custom) || !strings.Contains(res, `"rewrite":"newsletter"`) {
		t.Fatal(res)
	}
	model.Close()
	if res := ask("newsletter"); !strings.Contains(res, "星光信箱") || !strings.Contains(res, "原文摘录") {
		t.Fatal("model failure should preserve source", res)
	}
	admin.call("DELETE", docs+"/"+custom, "", 200)
	if res := search("newsletter"); strings.Contains(res, custom) {
		t.Fatal(res)
	}
}

func TestKnowledgeRanking(t *testing.T) {
	idx := &knowledgeIndex{settings: defaultKnowledge, count: 2, avg: 5}
	for _, s := range []sourceDoc{{ID: "body", Title: "技术笔记"}, {ID: "title", Title: "Golang"}} {
		p := passage{Text: "技术笔记"}
		if s.ID == "body" {
			p.Text = "Golang"
		}
		p.index(s)
		d := &knowledgeDoc{sourceDoc: s, Public: true, Count: 1}
		idx.docs = append(idx.docs, d)
		idx.admit(d, []passage{p}, true)
	}
	scorer := bm25Retriever{}
	rank := func(q string) []candidate {
		ranked, err := scorer.rank(t.Context(), idx, q, nil)
		if err != nil {
			t.Fatal(err)
		}
		return ranked
	}
	ranked := rank("有写 Go 的文章吗？")
	if len(ranked) != 2 || ranked[0].id != "title" {
		t.Fatal("expected title boosted via synonyms", ranked)
	}
	idx.settings.Weights[0] = 0
	ranked = rank("Go")
	if len(ranked) != 1 || ranked[0].id != "body" {
		t.Fatal("disabled title should no longer match", ranked)
	}
	if len(rank("google")) > 0 {
		t.Fatal("Go must not match google")
	}
	terms := queryTerms("C++ C# CI/CD Node.js", "")
	for _, word := range []string{"c++", "c#", "ci/cd", "node.js"} {
		if terms[word] != 1 {
			t.Fatal(word, terms)
		}
	}
}
func TestKnowledgeSplit(t *testing.T) {
	chunks := splitKnowledge("# 标题\n\n## 配置\n\n~~~sh\n# example\n~~~\n\n尾部内容", 300)
	if len(chunks) != 2 || chunks[0].Heading != "标题 / 配置" || chunks[1].Line != 9 || chunks[1].Text != "尾部内容" {
		t.Fatal(chunks)
	}
	long := splitKnowledge(strings.Repeat("星", 1500), 300)
	if len(long) < 5 || len([]rune(long[0].Text)) != 300 {
		t.Fatal("oversized paragraph")
	}
}
