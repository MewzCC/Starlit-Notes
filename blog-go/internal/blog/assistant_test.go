package blog

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func TestAssistantProxyIP(t *testing.T) {
	a := testApp(t)
	model := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		w.Write([]byte(`{"choices":[{"message":{"content":"ok"}}]}`))
	}))
	defer model.Close()
	a.cfg.Assistant = assistantConfig{URL: model.URL, Model: "test"}
	router := a.Router()
	for _, tc := range []struct{ peer, header, want string }{
		{"127.0.0.1:1234", "203.0.113.8", "203.0.113.8"},
		{"127.0.0.1:1234", "2001:db8::9", "2001:db8::9"},
		{"192.0.2.4:1234", "203.0.113.8", "192.0.2.4"},
	} {
		req := httptest.NewRequest("POST", "/api/assistant/chat", strings.NewReader(`{"question":"hi"}`))
		req.RemoteAddr = tc.peer
		req.Header.Set("X-Real-IP", tc.header)
		req.Header.Set("X-Forwarded-For", "192.0.2.99")
		w := httptest.NewRecorder()
		router.ServeHTTP(w, req)
		if w.Code != 200 {
			t.Fatal(w.Code, w.Body.String())
		}
		var count int64
		err := a.db.Table("operation_logs").Where("ip = ?", tc.want).Count(&count).Error
		if err != nil || count != 1 {
			t.Fatal(tc.want, count, err)
		}
		keys, err := a.cache.Keys(t.Context(), "blog:chat:"+tc.want+":*").Result()
		if err != nil || len(keys) != 1 {
			t.Fatal(tc.want, keys, err)
		}
	}
}

func TestAssistantModel(t *testing.T) {
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		var payload struct {
			Model    string
			Messages []chatMessage
		}
		if err := json.NewDecoder(r.Body).Decode(&payload); err != nil || payload.Model != "demo-model" || len(payload.Messages) != 1 || payload.Messages[0].Content != "hello" || r.Header.Get("Authorization") != "Bearer test-key" {
			t.Error("wrong request")
		}
		w.Write([]byte(`{"choices":[{"message":{"content":" Hi "}}]}`))
	}))
	defer server.Close()
	cfg := assistantConfig{URL: server.URL, Key: "test-key", Model: "demo-model"}
	text, err := cfg.complete(context.Background(), []chatMessage{{"user", "hello"}})
	if err != nil || text != "Hi" {
		t.Fatal(text, err)
	}
}

func TestAssistantPublicContext(t *testing.T) {
	a := testApp(t)
	guest := client{t, a.Router(), "", "test"}
	guest.call("POST", "/assistant/chat", `{"question":"hi"}`, 503)
	admin := guest
	admin.token = guest.post("/auth/login", `{"username":"admin@example.test","password":"admin-test-pass"}`).(obj)["token"].(string)
	add := func(text string) string {
		return admin.post("/articles", jsonString(obj{"title": "note", "summary": "summary", "content": text, "category": "Test", "tags": []string{"A"}})).(obj)["id"].(string)
	}
	public, private := add("PUBLIC-TEXT"), add("HIDDEN-TEXT")
	admin.post("/admin/articles/"+private+"/reject", "")
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		var payload struct{ Messages []chatMessage }
		if err := json.NewDecoder(r.Body).Decode(&payload); err != nil {
			t.Error(err)
		}
		body := jsonString(payload.Messages)
		if !strings.Contains(body, "PUBLIC-TEXT") || strings.Contains(body, "HIDDEN-TEXT") || !strings.Contains(body, "灯塔船长") || strings.Contains(body, admin.token) {
			t.Error("incorrect model context")
		}
		w.Write([]byte(`{"choices":[{"message":{"content":"答复"}}]}`))
	}))
	defer server.Close()
	a.cfg.Assistant = assistantConfig{URL: server.URL, Model: "test"}
	if guest.get("/site/settings").(obj)["aiEnabled"] != true {
		t.Fatal("missing flag")
	}
	guest.call("POST", "/assistant/chat", `{"question":" "}`, 400)
	guest.call("POST", "/assistant/chat", `{"question":"hi","sources":["a","b","c","d"]}`, 400)
	query := jsonString(obj{"question": "总结这篇", "island": true, "sources": []string{public, private}})
	if admin.post("/assistant/chat", query).(obj)["answer"] != "答复" {
		t.Fatal("missing answer")
	}
}
