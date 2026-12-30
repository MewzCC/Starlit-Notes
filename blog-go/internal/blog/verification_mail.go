package blog

import (
	"bytes"
	_ "embed"
	"encoding/base64"
	"fmt"
	"html/template"
	"mime"
	"mime/multipart"
	"net/mail"
	"net/textproto"
	"time"
)

//go:embed verification_mail.html
var verificationHTML string

//go:embed mail-coast.jpg
var mailCoast []byte

var verificationTemplate = template.Must(template.New("verification").Parse(verificationHTML))

func verificationMail(from, to, scene, code string) ([]byte, error) {
	data := struct {
		Title, Instruction, Code string
		Minutes                  int
	}{
		Title:       "欢迎加入星夜随笔",
		Instruction: "请返回注册页，输入以下验证码。",
		Code:        code,
		Minutes:     int(verificationCodeTTL / time.Minute),
	}
	subject := "星夜随笔 · 注册验证码"
	if scene == "password" {
		subject = "星夜随笔 · 重置密码验证码"
		data.Title = "重置星夜随笔密码"
		data.Instruction = "请在重置密码页输入以下验证码。"
	}
	var html bytes.Buffer
	if err := verificationTemplate.Execute(&html, data); err != nil {
		return nil, err
	}
	plain := fmt.Sprintf("%s\r\n\r\n%s\r\n验证码：%s（%d 分钟内有效）\r\n\r\n请勿将验证码告诉他人。如果不是你本人操作，请忽略此邮件。\r\n",
		data.Title, data.Instruction, code, data.Minutes)

	var msg bytes.Buffer
	alt := multipart.NewWriter(&msg)
	sender := mail.Address{Name: "星夜随笔", Address: from}
	fmt.Fprintf(&msg, "From: %s\r\nTo: %s\r\nSubject: %s\r\nDate: %s\r\n", sender.String(), to,
		mime.BEncoding.Encode("UTF-8", subject), time.Now().Format(time.RFC1123Z))
	fmt.Fprintf(&msg, "MIME-Version: 1.0\r\nContent-Language: zh-CN\r\nContent-Type: multipart/alternative; boundary=%q\r\n\r\n", alt.Boundary())
	if err := mailPart(alt, "text/plain; charset=UTF-8", "", []byte(plain)); err != nil {
		return nil, err
	}

	// Only the HTML alternative needs the inline artwork.
	var related bytes.Buffer
	group := multipart.NewWriter(&related)
	if err := mailPart(group, "text/html; charset=UTF-8", "", html.Bytes()); err != nil {
		return nil, err
	}
	if err := mailPart(group, "image/jpeg", "coast@starlit-notes", mailCoast); err != nil {
		return nil, err
	}
	if err := group.Close(); err != nil {
		return nil, err
	}
	part, err := alt.CreatePart(textproto.MIMEHeader{
		"Content-Type": {fmt.Sprintf(`multipart/related; type="text/html"; boundary=%q`, group.Boundary())},
	})
	if err != nil {
		return nil, err
	}
	if _, err := part.Write(related.Bytes()); err != nil {
		return nil, err
	}
	if err := alt.Close(); err != nil {
		return nil, err
	}
	return msg.Bytes(), nil
}

func mailPart(w *multipart.Writer, contentType, cid string, body []byte) error {
	h := textproto.MIMEHeader{"Content-Type": {contentType}, "Content-Transfer-Encoding": {"base64"}}
	if cid != "" {
		h.Set("Content-ID", "<"+cid+">")
		h.Set("Content-Disposition", "inline")
	}
	part, err := w.CreatePart(h)
	if err != nil {
		return err
	}
	// 57 bytes encode to one 76-character MIME line (RFC 2045).
	var line [78]byte
	for len(body) > 0 {
		n := min(len(body), 57)
		base64.StdEncoding.Encode(line[:], body[:n])
		end := base64.StdEncoding.EncodedLen(n)
		line[end], line[end+1] = '\r', '\n'
		if _, err := part.Write(line[:end+2]); err != nil {
			return err
		}
		body = body[n:]
	}
	return nil
}
