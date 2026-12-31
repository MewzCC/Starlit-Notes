package blog

import (
	"crypto/aes"
	"crypto/cipher"
	"crypto/hkdf"
	"crypto/sha256"
	"errors"
	"net/http"
	"net/url"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
	"gorm.io/gorm/clause"
)

type assistantSettings struct {
	ID              uint8
	Enabled         bool
	Endpoint, Model string
	EncryptedKey    []byte
	ContextTokens   int
}

// Bind a stored key to the exact chat endpoint. Never forward an old key
// to a different URL when testing or saving an edited form.
func keyCipher(secret []byte) (cipher.AEAD, error) {
	key, err := hkdf.Key(sha256.New, secret, nil, "myblog:assistant-settings:v1", 32)
	if err != nil {
		return nil, err
	}
	block, err := aes.NewCipher(key)
	if err != nil {
		return nil, err
	}
	return cipher.NewGCMWithRandomNonce(block)
}

func (r *request) storedAI() (assistantSettings, bool, error) {
	var row assistantSettings
	err := r.db.Table("assistant_settings").Where("id=1").Take(&row).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		c := r.cfg.Assistant
		return assistantSettings{Endpoint: c.URL, Model: c.Model, Enabled: c.enabled()}, true, nil
	}
	return row, false, err
}

func (r *request) aiEnabled() bool {
	row, _, err := r.storedAI()
	return err == nil && row.Enabled
}

func (r *request) savedKey(row assistantSettings, env bool) (string, error) {
	if env {
		return r.cfg.Assistant.Key, nil
	}
	if len(row.EncryptedKey) == 0 {
		return "", nil
	}
	aead, err := keyCipher(r.cfg.Secret)
	if err != nil {
		return "", err
	}
	key, err := aead.Open(nil, nil, row.EncryptedKey, []byte(row.Endpoint))
	if err != nil {
		return "", bad("密钥无法解密，请重新输入 API Key")
	}
	return string(key), nil
}

func (r *request) activeAI() (assistantConfig, bool, error) {
	row, env, err := r.storedAI()
	if err != nil || !row.Enabled {
		return assistantConfig{}, false, err
	}
	key, err := r.savedKey(row, env)
	return assistantConfig{URL: row.Endpoint, Model: row.Model, Key: key, ContextTokens: row.ContextTokens}, true, err
}

func getAI(r *request) (any, error) {
	row, env, err := r.storedAI()
	if err != nil {
		return nil, err
	}
	return gin.H{"contextTokens": row.ContextTokens, "url": row.Endpoint, "model": row.Model, "enabled": row.Enabled,
		"hasKey":  len(row.EncryptedKey) > 0 || (env && r.cfg.Assistant.Key != ""),
		"fromEnv": env && row.Endpoint != ""}, nil
}

// Accept a service origin, a versioned base URL, or a complete chat URL.
func chatURL(raw string) (string, error) {
	u, err := url.Parse(strings.TrimSpace(raw))
	if err != nil || u.Hostname() == "" || u.User != nil || u.RawQuery != "" || u.ForceQuery || u.Fragment != "" ||
		(u.Scheme != "https" && u.Scheme != "http") || len(raw) > 2048 {
		return "", bad("请填写 HTTP 或 HTTPS 接口地址，不要包含账号、密钥或查询参数")
	}
	u.Path = strings.TrimRight(u.Path, "/")
	if u.Path == "" {
		u.Path = "/v1"
	}
	if !strings.HasSuffix(u.Path, "/chat/completions") {
		u.Path += "/chat/completions"
	}
	if len(u.String()) > 2048 {
		return "", bad("接口地址过长")
	}
	return u.String(), nil
}

func formAI(r *request, modelsOnly bool) (assistantConfig, bool, error) {
	var in struct {
		URL, Model, APIKey string
		Enabled, ClearKey  bool
		ContextTokens      int
	}
	var cfg assistantConfig
	r.Request.Body = http.MaxBytesReader(r.Writer, r.Request.Body, 16<<10)
	if err := r.bind(&in); err != nil {
		return cfg, false, err
	}
	cfg.ContextTokens = in.ContextTokens
	if cfg.ContextTokens != 0 && (cfg.ContextTokens < 4096 || cfg.ContextTokens > 16777216) {
		return cfg, false, bad("上下文容量请输入 4096 到 16777216 之间的整数，或留空使用自动模式")
	}
	cfg.Key = strings.TrimSpace(in.APIKey)
	cfg.Model = strings.TrimSpace(in.Model)
	if len(cfg.Key) > 4096 || strings.ContainsAny(cfg.Key, "\r\n") || utf8.RuneCountInString(cfg.Model) > 255 {
		return cfg, false, bad("请检查密钥和模型名称长度")
	}
	if cfg.Model == "" && !modelsOnly {
		return cfg, false, bad("请输入或选择模型")
	}
	endpoint, err := chatURL(in.URL)
	if err != nil {
		return cfg, false, err
	}
	cfg.URL = endpoint
	if cfg.Key == "" && !in.ClearKey {
		row, env, err := r.storedAI()
		if err != nil {
			return cfg, false, err
		}
		if len(row.EncryptedKey) > 0 || (env && r.cfg.Assistant.Key != "") {
			old, err := chatURL(row.Endpoint)
			if err != nil || old != endpoint {
				return cfg, false, bad("接口地址已变更，请重新输入 API Key 或选择清除密钥")
			}
			cfg.Key, err = r.savedKey(row, env)
			if err != nil {
				return cfg, false, err
			}
		}
	}
	return cfg, in.Enabled, nil
}

func saveAI(r *request) (any, error) {
	cfg, enabled, err := formAI(r, false)
	if err != nil {
		return nil, err
	}
	row := assistantSettings{ID: 1, Enabled: enabled, ContextTokens: cfg.ContextTokens, Endpoint: cfg.URL, Model: cfg.Model, EncryptedKey: []byte{}}
	if cfg.Key != "" {
		aead, err := keyCipher(r.cfg.Secret)
		if err != nil {
			return nil, err
		}
		row.EncryptedKey = aead.Seal(nil, nil, []byte(cfg.Key), []byte(cfg.URL))
	}
	if err = r.db.Table("assistant_settings").Clauses(clause.OnConflict{UpdateAll: true}).Create(&row).Error; err != nil {
		return nil, err
	}
	return getAI(r)
}

func listAIModels(r *request) (any, error) {
	cfg, _, err := formAI(r, true)
	if err != nil {
		return nil, err
	}
	return cfg.models(r.ctx)
}
func testAI(r *request) (any, error) {
	cfg, _, err := formAI(r, false)
	if err != nil {
		return nil, err
	}
	started := time.Now()
	streaming, err := cfg.generate(r.ctx, []chatMessage{{"user", "只回复 OK"}}, true, func(string) error { return nil })
	if err != nil {
		return nil, err
	}
	return gin.H{"latencyMs": time.Since(started).Milliseconds(), "streaming": streaming}, nil
}
