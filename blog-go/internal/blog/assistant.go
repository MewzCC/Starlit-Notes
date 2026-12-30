package blog

import (
	"net/http"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/gin-gonic/gin"
)

type assistantConfig struct{ URL, Model, Key string }

func (c assistantConfig) enabled() bool { return c.URL != "" && c.Model != "" }

type chatMessage struct {
	Role    string `json:"role"`
	Content string `json:"content"`
}

func assistantChat(r *request) (any, error) {
	cfg, enabled, err := r.activeAI()
	if err != nil || !enabled || !cfg.enabled() {
		return nil, fail(503, "尚未配置模型")
	}
	var input struct {
		Question string
		Stream   bool
		Island   bool
		History  []struct{ Question, Answer string }
		Sources  []string
	}
	r.Request.Body = http.MaxBytesReader(r.Writer, r.Request.Body, 32<<10)
	if err := r.bind(&input); err != nil {
		return nil, err
	}
	input.Question = strings.TrimSpace(input.Question)
	if input.Question == "" || utf8.RuneCountInString(input.Question) > 500 || len(input.History) > 2 || len(input.Sources) > 3 {
		return nil, bad("请缩短提问或对话内容")
	}
	// Same trust boundary as audit logs: only the loopback proxy sets X-Real-IP.
	key := "blog:chat:" + r.ClientIP() + ":" + time.Now().UTC().Format("200601021504")
	count, err := r.cache.Incr(r.ctx, key).Result()
	if err != nil {
		return nil, fail(503, "问答暂不可用")
	}
	if count == 1 {
		r.cache.Expire(r.ctx, key, 2*time.Minute)
	}
	if count > 10 {
		return nil, fail(429, "提问过于频繁，请稍后再试")
	}

	// Only IDs cross the trust boundary. Fetch the actual text from published rows.
	var sources []struct{ Title, Summary, Content string }
	if len(input.Sources) > 0 {
		err = r.db.Table("articles").Select("title,LEFT(summary,400) summary,LEFT(content,2200) content").
			Where("id IN ? AND status='APPROVED'", input.Sources).Limit(3).Find(&sources).Error
		if err != nil {
			return nil, err
		}
	}
	mode := "classic"
	if input.Island {
		mode = "island"
	}
	persona, err := readPersona(r.db, mode)
	if err != nil {
		return nil, err
	}
	messages := []chatMessage{{"system", persona.systemMessage()}}
	for _, turn := range input.History {
		if utf8.RuneCountInString(turn.Question) > 500 || utf8.RuneCountInString(turn.Answer) > 1000 {
			return nil, bad("历史对话过长")
		}
		messages = append(messages, chatMessage{"user", turn.Question}, chatMessage{"assistant", turn.Answer})
	}
	messages = append(messages, chatMessage{"user", "公开资料：" + jsonString(sources) + "\n本次问题：" + input.Question})
	if input.Stream {
		return nil, streamChat(r, cfg, messages)
	}
	answer, err := cfg.complete(r.ctx, messages)
	if err != nil || answer == "" {
		return nil, fail(502, "模型暂时没有回应")
	}
	return gin.H{"answer": answer}, nil
}
