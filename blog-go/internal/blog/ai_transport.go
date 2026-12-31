package blog

import (
	"bufio"
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net"
	"net/http"
	"net/netip"
	"sort"
	"strings"
	"time"
)

// Check the address actually dialed, including after DNS resolution.
// Local models can be configured with localhost or an explicit private IP.
func dialAI(ctx context.Context, network, address string) (net.Conn, error) {
	host, port, err := net.SplitHostPort(address)
	if err != nil {
		return nil, err
	}
	ips, err := net.DefaultResolver.LookupNetIP(ctx, "ip", host)
	if err != nil {
		return nil, err
	}
	explicit, parseErr := netip.ParseAddr(host)
	dialer := net.Dialer{Timeout: 8 * time.Second}
	for _, ip := range ips {
		ip = ip.Unmap()
		if ip.IsLinkLocalUnicast() || ip.IsUnspecified() || ip.IsMulticast() {
			continue
		}
		if ip.IsPrivate() || ip.IsLoopback() {
			if !(parseErr == nil && explicit.Unmap() == ip) && !(strings.EqualFold(host, "localhost") && ip.IsLoopback()) {
				continue
			}
		}
		conn, err := dialer.DialContext(ctx, network, net.JoinHostPort(ip.String(), port))
		if err == nil {
			return conn, nil
		}
	}
	return nil, fmt.Errorf("模型地址不可达")
}

const maxReplyTokens = 2000

var contextExceeded = fail(502, "对话超过模型上下文容量，请缩短提问")

var modelClient = &http.Client{
	Timeout:       90 * time.Second,
	Transport:     &http.Transport{DialContext: dialAI, TLSHandshakeTimeout: 10 * time.Second, ResponseHeaderTimeout: 45 * time.Second, IdleConnTimeout: 60 * time.Second, ForceAttemptHTTP2: true},
	CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse },
}

func (cfg assistantConfig) call(ctx context.Context, endpoint string, body []byte) (*http.Response, error) {
	method := http.MethodPost
	if body == nil {
		method = http.MethodGet
	}
	req, err := http.NewRequestWithContext(ctx, method, endpoint, bytes.NewReader(body))
	if err != nil {
		return nil, bad("接口地址无效")
	}
	if body != nil {
		req.Header.Set("Content-Type", "application/json")
	}
	if cfg.Key != "" {
		req.Header.Set("Authorization", "Bearer "+cfg.Key)
	}
	res, err := modelClient.Do(req)
	if err != nil {
		return nil, fail(502, "无法连接模型服务，请检查地址、网络和证书")
	}
	if res.StatusCode == http.StatusOK {
		return res, nil
	}
	defer res.Body.Close()
	if res.StatusCode == 400 || res.StatusCode == 422 || res.StatusCode == 413 {
		detail, _ := io.ReadAll(io.LimitReader(res.Body, 8192))
		msg := strings.ToLower(string(detail))
		for _, marker := range []string{"context_length_exceeded", "maximum context length", "context window exceeded", "exceeds the context window", "prompt is too long", "input token limit", "上下文长度超限"} {
			if strings.Contains(msg, marker) {
				return nil, contextExceeded
			}
		}
	}
	switch res.StatusCode {
	case 401, 403:
		return nil, fail(502, "认证失败，请检查 API Key 和访问权限")
	case 404:
		return nil, fail(502, "未找到接口或模型，请检查 API 地址和模型名")
	case 429:
		return nil, fail(502, "模型服务限流或额度不足，请稍后再试")
	default:
		return nil, fail(502, fmt.Sprintf("模型服务返回 HTTP %d，请检查接口与模型是否兼容", res.StatusCode))
	}
}

func (cfg assistantConfig) models(ctx context.Context) ([]string, error) {
	endpoint := strings.TrimSuffix(cfg.URL, "/chat/completions") + "/models"
	res, err := cfg.call(ctx, endpoint, nil)
	if err != nil {
		return nil, err
	}
	defer res.Body.Close()
	var result struct{ Data []struct{ ID string } }
	if err = json.NewDecoder(io.LimitReader(res.Body, 4<<20)).Decode(&result); err != nil {
		return nil, fail(502, "无法读取模型列表，可以手动填写模型名")
	}
	seen := map[string]bool{}
	ids := []string{}
	for _, item := range result.Data {
		id := strings.TrimSpace(item.ID)
		if id != "" && !seen[id] {
			seen[id] = true
			ids = append(ids, id)
		}
	}
	if len(ids) == 0 {
		return nil, fail(502, "没有可用模型，可以手动填写模型名")
	}
	sort.Strings(ids)
	return ids, nil
}

type completion struct {
	Choices []struct {
		Delta   chatMessage
		Message chatMessage
		Finish  string `json:"finish_reason"`
	}
	Error json.RawMessage
}

func (cfg assistantConfig) generate(ctx context.Context, messages []chatMessage, stream bool, emit func(string) error) (bool, error) {
	// The provider counts tokens with the selected model's tokenizer. Only
	// retry an explicit overflow before streaming, never ordinary API errors.
	for attempt := 0; ; attempt++ {
		started, err := cfg.generateOnce(ctx, messages, stream, emit)
		if err != contextExceeded || started || ctx.Err() != nil || len(messages) < 4 || messages[0].Role != "system" {
			return started, err
		}
		end := 1
		for end+2 < len(messages) && messages[end].Role == "user" && messages[end+1].Role == "assistant" {
			end += 2
		}
		if end == 1 {
			return false, err
		}
		// Preserve system, references and question. Halve history; on the
		// final retry drop all remaining pairs to bound provider calls.
		drop := (end/2 + 1) / 2
		if attempt >= 3 {
			drop = end / 2
		}
		messages = append([]chatMessage{messages[0]}, messages[1+2*drop:]...)
	}
}

func (cfg assistantConfig) generateOnce(ctx context.Context, messages []chatMessage, stream bool, emit func(string) error) (bool, error) {
	body, err := json.Marshal(map[string]any{"model": cfg.Model, "messages": messages, "max_tokens": maxReplyTokens, "stream": stream})
	if err != nil {
		return false, err
	}
	res, err := cfg.call(ctx, cfg.URL, body)
	if err != nil {
		return false, err
	}
	defer res.Body.Close()
	input := bufio.NewReader(io.LimitReader(res.Body, 4<<20))
	prefix, _ := input.Peek(5)
	invalid := fail(502, "模型没有返回有效的文本，请检查接口和模型名")
	if !strings.HasPrefix(strings.ToLower(res.Header.Get("Content-Type")), "text/event-stream") && string(prefix) != "data:" {
		var value completion
		if json.NewDecoder(input).Decode(&value) != nil || len(value.Choices) == 0 {
			return false, invalid
		}
		text := strings.TrimSpace(value.Choices[0].Message.Content)
		if text == "" {
			return false, invalid
		}
		return false, emit(text)
	}
	scanner := bufio.NewScanner(input)
	scanner.Buffer(make([]byte, 4096), 256<<10)
	seen, finished := false, false
	for scanner.Scan() {
		line, ok := strings.CutPrefix(scanner.Text(), "data:")
		if !ok {
			continue
		}
		line = strings.TrimSpace(line)
		if line == "[DONE]" {
			finished = true
			break
		}
		if line == "" {
			continue
		}
		var value completion
		if json.Unmarshal([]byte(line), &value) != nil || (len(value.Error) > 0 && string(value.Error) != "null") {
			return true, invalid
		}
		if len(value.Choices) == 0 {
			continue
		}
		choice := value.Choices[0]
		if choice.Finish != "" {
			finished = true
		}
		if text := choice.Delta.Content; text != "" {
			if strings.TrimSpace(text) != "" {
				seen = true
			}
			if err := emit(text); err != nil {
				return true, err
			}
		}
	}
	if !seen || !finished || scanner.Err() != nil {
		return true, invalid
	}
	return true, nil
}

func (cfg assistantConfig) complete(ctx context.Context, messages []chatMessage) (string, error) {
	var text strings.Builder
	_, err := cfg.generate(ctx, messages, false, func(part string) error { _, err := text.WriteString(part); return err })
	return text.String(), err
}

// Do not commit the SSE headers until the first token. Early failures still use
// the standard API error envelope; late failures keep the visible partial answer.
func streamChat(r *request, cfg assistantConfig, messages []chatMessage, hits []kbHit, local string) error {
	send := func(data string) error {
		if !r.Writer.Written() {
			r.Header("Content-Type", "text/event-stream; charset=utf-8")
			r.Header("Cache-Control", "no-cache, no-transform")
			r.Header("X-Accel-Buffering", "no")
		}
		if _, err := fmt.Fprintf(r.Writer, "data: %s\n\n", data); err != nil {
			return err
		}
		r.Writer.Flush()
		return nil
	}
	emit := func(text string) error {
		if !r.Writer.Written() && len(hits) > 0 {
			if err := send(jsonString(map[string]any{"references": hits})); err != nil {
				return err
			}
		}
		return send(jsonString(map[string]string{"text": text}))
	}
	var err error
	if local != "" {
		err = emit(local)
	} else {
		_, err = cfg.generate(r.ctx, messages, true, emit)
	}
	if err != nil {
		if !r.Writer.Written() {
			return err
		}
		if r.ctx.Err() == nil {
			_ = send(`{"error":"回答中断，请重试"}`)
		}
		return nil
	}
	return send("[DONE]")
}
