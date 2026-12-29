package blog

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func TestPersonaSettingsAndChat(t *testing.T) {
	a := testApp(t)
	guest := client{t, a.Router(), "", "test"}
	const path = "/admin/ai/personas"
	guest.call("GET", path, "", 403)
	guest.call("PUT", path+"/classic", "{}", 403)
	admin := guest
	admin.token = guest.post("/auth/login", `{"username":"admin@example.test","password":"admin-test-pass"}`).(obj)["token"].(string)
	initial := admin.get(path).(obj)
	defaults := initial["defaults"].(obj)
	if jsonString(initial["personas"]) != jsonString(defaults) || len(defaults) != 2 {
		t.Fatal(initial)
	}
	admin.call("PUT", path+"/other", jsonString(defaults["classic"]), 400)
	for _, invalid := range []obj{
		{"role": " ", "prompt": "abc"}, {"role": "abc", "prompt": "\n"},
		{"role": strings.Repeat("角", 121), "prompt": "abc"}, {"role": "abc", "prompt": strings.Repeat("文", 4001)},
	} {
		admin.call("PUT", path+"/classic", jsonString(invalid), 400)
	}
	paper := obj{"role": "编辑", "prompt": "先说重点\n再推荐书目"}
	captain := obj{"role": "航海家", "prompt": "谈谈潮汐"}
	admin.call("PUT", path+"/classic", jsonString(obj{"role": " 编辑 ", "prompt": paper["prompt"], "mode": "island"}), 200)
	admin.call("PUT", path+"/island", jsonString(captain), 200)
	check := func(classic any) {
		t.Helper()
		saved := admin.get(path).(obj)["personas"].(obj)
		if jsonString(saved["classic"]) != jsonString(classic) || jsonString(saved["island"]) != jsonString(captain) {
			t.Fatal(saved)
		}
	}
	check(paper)
	if strings.Contains(jsonString(guest.get("/site/settings")), "潮汐") {
		t.Fatal("public settings exposed prompt")
	}
	systems := make(chan string, 1)
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		var req struct{ Messages []chatMessage }
		if json.NewDecoder(r.Body).Decode(&req) != nil || len(req.Messages) < 2 || req.Messages[0].Role != "system" {
			t.Error("missing system message")
			w.WriteHeader(400)
			return
		}
		systems <- req.Messages[0].Content
		w.Write([]byte(`{"choices":[{"message":{"content":"OK"}}]}`))
	}))
	defer server.Close()
	a.cfg.Assistant = assistantConfig{URL: server.URL, Model: "test"}
	ask := func(island bool, name string, want, other obj) {
		t.Helper()
		guest.post("/assistant/chat", jsonString(obj{"question": "你好", "island": island, "prompt": "override"}))
		system := <-systems
		if !strings.Contains(system, name) || !strings.Contains(system, want["role"].(string)) || !strings.Contains(system, want["prompt"].(string)) || strings.Contains(system, other["prompt"].(string)) || strings.Contains(system, "override") {
			t.Fatal(system)
		}
	}
	ask(false, "纸仔", paper, captain)
	ask(true, "灯塔船长", captain, paper)
	admin.call("PUT", path+"/classic", jsonString(defaults["classic"]), 200)
	check(defaults["classic"])
	ask(false, "纸仔", defaults["classic"].(obj), paper)
}
