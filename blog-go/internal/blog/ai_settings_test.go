package blog

import (
	"bufio"
	"bytes"
	"encoding/json"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"
)

func TestAssistantSettingsAndStream(t *testing.T) {
	a := testApp(t)
	guest := client{t, a.Router(), "", "test"}
	for _, method := range []string{"GET", "PUT"} {
		guest.call(method, "/admin/ai", "", 403)
	}
	for _, op := range []string{"models", "test"} {
		guest.call("POST", "/admin/ai/"+op, "", 403)
	}
	admin := guest
	admin.token = guest.post("/auth/login", `{"username":"admin@example.test","password":"admin-test-pass"}`).(obj)["token"].(string)
	release := make(chan struct{})
	provider := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Header.Get("Authorization") != "Bearer secret-demo-value" {
			w.WriteHeader(401)
			return
		}
		if r.URL.Path == "/v1/models" && r.Method == "GET" {
			io.WriteString(w, `{"data":[{"id":"test2"},{"id":"test1"},{"id":"test2"}]}`)
			return
		}
		var req struct {
			Model    string
			Stream   bool
			Messages []chatMessage
		}
		if json.NewDecoder(r.Body).Decode(&req) != nil || len(req.Messages) == 0 || req.Model != "test1" || !req.Stream || r.URL.Path != "/v1/chat/completions" {
			t.Error("unexpected model request")
			w.WriteHeader(400)
			return
		}
		w.Header().Set("Content-Type", "text/event-stream")
		io.WriteString(w, ": keepalive\n\ndata: {\"choices\":[{\"delta\":{\"content\":\"星\"}}]}\r\n\r\n")
		w.(http.Flusher).Flush()
		if len(req.Messages) > 1 {
			if len(req.Messages) != 4 || req.Messages[1].Content != "recent" {
				t.Error("context limit did not keep latest pair", len(req.Messages))
			}
			select {
			case <-release:
			case <-r.Context().Done():
				return
			case <-time.After(5 * time.Second):
				t.Error("first token was buffered")
				return
			}
		}
		io.WriteString(w, "data: {\"choices\":[{\"delta\":{\"content\":\"夜\"}}]}\n\ndata: [DONE]\n\n")
	}))
	defer provider.Close()
	input := obj{"url": provider.URL + "/v1/", "apiKey": "secret-demo-value", "enabled": true}
	if ids := admin.post("/admin/ai/models", jsonString(input)).([]any); len(ids) != 2 || ids[0] != "test1" {
		t.Fatal(ids)
	}
	input["model"] = "test1"
	if admin.post("/admin/ai/test", jsonString(input)).(obj)["streaming"] != true {
		t.Fatal("not streaming")
	}
	if admin.get("/admin/ai").(obj)["enabled"] != false {
		t.Fatal("test mutated active configuration")
	}
	input["contextTokens"] = 4095
	admin.call("PUT", "/admin/ai", jsonString(input), 400)
	input["contextTokens"] = 1000000
	admin.call("PUT", "/admin/ai", jsonString(input), 200)
	if admin.get("/admin/ai").(obj)["contextTokens"] != float64(1000000) {
		t.Fatal("context not persisted")
	}
	input["contextTokens"] = 4096
	result := admin.call("PUT", "/admin/ai", jsonString(input), 200).(obj)
	if result["hasKey"] != true || strings.Contains(jsonString(result), "secret-demo-value") {
		t.Fatal("missing or exposed credential")
	}
	var data []byte
	if err := a.db.Raw("SELECT encrypted_key FROM assistant_settings").Row().Scan(&data); err != nil || len(data) == 0 || bytes.Contains(data, []byte("secret-demo-value")) {
		t.Fatal("invalid key storage")
	}
	delete(input, "apiKey")
	admin.post("/admin/ai/test", jsonString(input))
	input["url"] = provider.URL + "/other"
	admin.call("POST", "/admin/ai/models", jsonString(input), 400)
	input["url"] = provider.URL
	if guest.get("/site/settings").(obj)["aiEnabled"] != true {
		t.Fatal("public state missing")
	}
	backend := httptest.NewServer(guest.h)
	defer backend.Close()
	res, err := http.Post(backend.URL+"/api/assistant/chat", "application/json", strings.NewReader(jsonString(obj{"stream": true, "question": "test", "history": []obj{{"question": "old", "answer": strings.Repeat("旧", 5000)}, {"question": "recent", "answer": "ok"}}})))
	if err != nil {
		t.Fatal(err)
	}
	defer res.Body.Close()
	reader := bufio.NewReader(res.Body)
	first, err := reader.ReadString('\n')
	close(release)
	if err != nil || !strings.Contains(first, "星") || res.Header.Get("X-Accel-Buffering") != "no" {
		t.Fatalf("first %q %v", first, err)
	}
	rest, err := io.ReadAll(reader)
	if err != nil || !strings.Contains(string(rest), "夜") || !strings.HasSuffix(string(rest), "data: [DONE]\n\n") {
		t.Fatalf("unexpected stream %q", rest)
	}
	input["enabled"] = false
	input["clearKey"] = true
	input["contextTokens"] = 0
	saved := admin.call("PUT", "/admin/ai", jsonString(input), 200).(obj)
	if saved["contextTokens"] != float64(0) || saved["hasKey"] != false || saved["enabled"] != false {
		t.Fatal("failed to clear")
	}
	guest.call("POST", "/assistant/chat", `{"question":"hi"}`, 503)
}

func TestAssistantEndpoint(t *testing.T) {
	for _, raw := range []string{"https://example.test", "https://example.test/v1/", "https://example.test/v1/chat/completions"} {
		if url, err := chatURL(raw); err != nil || url != "https://example.test/v1/chat/completions" {
			t.Fatal(url, err)
		}
	}
	for _, raw := range []string{"ftp://example.test", "https://user@example.test", "https://example.test/?key=secret", " "} {
		if _, err := chatURL(raw); err == nil {
			t.Fatal("accepted invalid endpoint")
		}
	}
}
