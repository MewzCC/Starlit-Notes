package blog

import (
	"bytes"
	"encoding/base64"
	"io"
	"mime"
	"mime/multipart"
	"net/mail"
	"strings"
	"testing"
)

func TestVerificationMail(t *testing.T) {
	for _, tc := range []struct{ scene, action, title string }{
		{"register", "注册", "欢迎加入星夜随笔"},
		{"password", "重置密码", "重置星夜随笔密码"},
	} {
		t.Run(tc.scene, func(t *testing.T) {
			msg, err := verificationMail("sender@example.test", "reader@example.test", tc.scene, "628351")
			if err != nil {
				t.Fatal(err)
			}
			m, err := mail.ReadMessage(bytes.NewReader(msg))
			if err != nil {
				t.Fatal(err)
			}
			from, err := m.Header.AddressList("From")
			if err != nil || len(from) != 1 || from[0].Name != "星夜随笔" || from[0].Address != "sender@example.test" {
				t.Fatal("invalid sender", err)
			}
			subject, err := new(mime.WordDecoder).DecodeHeader(m.Header.Get("Subject"))
			if err != nil || subject != "星夜随笔 · "+tc.action+"验证码" {
				t.Fatal("unexpected subject", subject, err)
			}
			parts := func(body io.Reader, header, want string) *multipart.Reader {
				t.Helper()
				kind, params, err := mime.ParseMediaType(header)
				if err != nil || kind != want {
					t.Fatalf("expected %s, got %s", want, header)
				}
				return multipart.NewReader(body, params["boundary"])
			}
			read := func(r *multipart.Reader, want string) *multipart.Part {
				t.Helper()
				p, err := r.NextPart()
				if err != nil || !strings.HasPrefix(p.Header.Get("Content-Type"), want) {
					t.Fatalf("missing %s part: %v", want, err)
				}
				return p
			}
			decode := func(p *multipart.Part) []byte {
				t.Helper()
				body, err := io.ReadAll(base64.NewDecoder(base64.StdEncoding, p))
				if err != nil || p.Header.Get("Content-Transfer-Encoding") != "base64" {
					t.Fatal("invalid encoding", err)
				}
				return body
			}
			alt := parts(m.Body, m.Header.Get("Content-Type"), "multipart/alternative")
			plain := string(decode(read(alt, "text/plain")))
			group := read(alt, "multipart/related")
			related := parts(group, group.Header.Get("Content-Type"), "multipart/related")
			html := string(decode(read(related, "text/html")))
			for _, body := range []string{plain, html} {
				if !strings.Contains(body, tc.title) || !strings.Contains(body, "10 分钟") || strings.Count(body, "628351") != 1 {
					t.Error("incorrect verification message")
				}
			}
			img := read(related, "image/jpeg")
			cid := strings.Trim(img.Header.Get("Content-ID"), "<>")
			if cid == "" || !strings.Contains(html, "cid:"+cid) || !bytes.Equal(decode(img), mailCoast) {
				t.Error("inline artwork does not match HTML")
			}
		})
	}
}
