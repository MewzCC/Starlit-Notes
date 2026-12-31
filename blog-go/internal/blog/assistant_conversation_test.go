package blog

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"
)

func TestAssistantClock(t *testing.T) {
	t0 := time.Date(2026, 12, 31, 18, 0, 0, 0, time.UTC)
	local := assistantClock(t0, "", nil)
	if reply := clockReply("今天星期几？", local); !strings.Contains(reply, "2027年01月01日") || !strings.Contains(reply, "星期五") {
		t.Fatal(reply)
	}
	if reply := clockReply("昨天几号", local); !strings.Contains(reply, "2026年12月31日") || !strings.Contains(reply, "星期四") {
		t.Fatal(reply)
	}
	west := -480
	if reply := clockReply("现在几点了？", assistantClock(t0, "invalid-zone", &west)); !strings.Contains(reply, "10:00:00") || !strings.Contains(reply, "UTC-08:00") {
		t.Fatal(reply)
	}
	for _, q := range []string{"写一个判断今天星期几的程序", "今天什么天气", "现在的新闻"} {
		if clockReply(q, local) != "" {
			t.Fatal("misclassified", q)
		}
	}
}

func TestAssistantGeneralConversation(t *testing.T) {
	a := testApp(t)
	guest := client{t, a.Router(), "", "conversation"}
	calls := 0
	model := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		calls++
		var payload struct {
			Messages  []chatMessage
			MaxTokens int `json:"max_tokens"`
		}
		if err := json.NewDecoder(r.Body).Decode(&payload); err != nil {
			t.Error(err)
		}
		system := payload.Messages[0].Content
		if !strings.Contains(system, "当前时间") || !strings.Contains(system, "通用知识") || !strings.Contains(system, "没有联网查询工具") || payload.MaxTokens < 1000 {
			t.Error("conversation context missing")
		}
		if len(payload.Messages) < 62 || len(payload.Messages[2].Content) < 3000 {
			t.Error("history was truncated", len(payload.Messages))
		}
		last := payload.Messages[len(payload.Messages)-1]
		if last.Role != "user" || last.Content != "陪我聊聊如何培养阅读习惯" {
			t.Error("question distorted", last)
		}
		if r.URL.Path == "/stream" {
			w.Header().Set("Content-Type", "text/event-stream")
			w.Write([]byte("data: {\"choices\":[{\"delta\":{\"content\":\"可以从感兴趣的内容开始。\"}}]}\n\ndata: [DONE]\n\n"))
			return
		}
		w.Write([]byte(`{"choices":[{"message":{"content":"可以从感兴趣的内容开始。"}}]}`))
	}))
	defer model.Close()
	a.cfg.Assistant = assistantConfig{URL: model.URL, Model: "test"}
	history := []obj{}
	for range 30 {
		history = append(history, obj{"question": "我喜欢读书", "answer": strings.Repeat("书", 3000)})
	}
	query := obj{"question": "陪我聊聊如何培养阅读习惯", "knowledge": true, "history": history, "utcOffsetMinutes": 480}
	if reply := guest.post("/assistant/chat", jsonString(query)).(obj); reply["answer"] != "可以从感兴趣的内容开始。" {
		t.Fatal("no-hit query bypassed model", reply)
	}
	if calls != 1 {
		t.Fatal("model not called", calls)
	}
	a.cfg.Assistant.URL = model.URL + "/stream"
	query["stream"] = true
	req := httptest.NewRequest("POST", "/api/assistant/chat", strings.NewReader(jsonString(query)))
	req.Header.Set("Content-Type", "application/json")
	w := httptest.NewRecorder()
	a.Router().ServeHTTP(w, req)
	if !strings.Contains(w.Body.String(), "可以从感兴趣的内容开始") || !strings.Contains(w.Body.String(), "[DONE]") || calls != 2 {
		t.Fatal(w.Body.String())
	}
	// Dates remain available independently of the model and retrieval.
	a.cfg.Assistant = assistantConfig{}
	if reply := guest.post("/assistant/chat", `{"question":"今天星期几？","knowledge":true,"utcOffsetMinutes":480}`).(obj); !strings.Contains(reply["answer"].(string), "星期") || strings.Contains(reply["answer"].(string), "匹配") {
		t.Fatal(reply)
	}
	if reply := guest.post("/assistant/chat", `{"question":"一起聊点人生吧","knowledge":true}`).(obj); !strings.Contains(reply["answer"].(string), "模型") {
		t.Fatal("missing availability explanation", reply)
	}
}
func TestModelHistoryOverflow(t *testing.T) {
	calls := 0
	model := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		calls++
		var p struct{ Messages []chatMessage }
		if err := json.NewDecoder(r.Body).Decode(&p); err != nil {
			t.Error(err)
		}
		if calls == 1 {
			w.WriteHeader(400)
			w.Write([]byte(`{"error":{"code":"context_length_exceeded"}}`))
			return
		}
		if jsonString(p.Messages) != jsonString([]chatMessage{{"system", "system"}, {"user", "recent"}, {"assistant", "answer"}, {"user", "sources"}, {"user", "question"}}) {
			t.Error(p.Messages)
		}
		w.Write([]byte(`{"choices":[{"message":{"content":"ok"}}]}`))
	}))
	defer model.Close()
	cfg := assistantConfig{URL: model.URL, Model: "small"}
	reply, err := cfg.complete(context.Background(), []chatMessage{{"system", "system"}, {"user", "old"}, {"assistant", "old answer"}, {"user", "recent"}, {"assistant", "answer"}, {"user", "sources"}, {"user", "question"}})
	if err != nil || reply != "ok" || calls != 2 {
		t.Fatal(reply, err, calls)
	}
}
