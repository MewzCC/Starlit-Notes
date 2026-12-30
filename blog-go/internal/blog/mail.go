package blog

import (
	"crypto/tls"
	"net"
	"net/smtp"
	"time"
)

type mailConfig struct {
	Host, Port, Username, Password, From string
	Mock                                 bool
}

// Wait for SMTP acceptance before reporting delivery. Never expose the code on failure.
func (m mailConfig) send(to, scene, code string) error {
	if m.Host == "" || m.Username == "" || m.Password == "" {
		return fail(500, "SMTP 账号或授权码未配置")
	}
	message, err := verificationMail(m.From, to, scene, code)
	if err != nil {
		return err
	}
	conn, err := net.DialTimeout("tcp", net.JoinHostPort(m.Host, m.Port), 8*time.Second)
	if err != nil {
		return err
	}
	defer conn.Close()
	conn.SetDeadline(time.Now().Add(30 * time.Second))
	cfg := &tls.Config{ServerName: m.Host, MinVersion: tls.VersionTLS12}
	if m.Port == "465" {
		conn = tls.Client(conn, cfg)
	}
	c, err := smtp.NewClient(conn, m.Host)
	if err != nil {
		return err
	}
	defer c.Close()
	if m.Port != "465" {
		if err = c.StartTLS(cfg); err != nil {
			return err
		}
	}
	if err = c.Auth(smtp.PlainAuth("", m.Username, m.Password, m.Host)); err != nil {
		return err
	}
	if err = c.Mail(m.From); err != nil {
		return err
	}
	if err = c.Rcpt(to); err != nil {
		return err
	}
	w, err := c.Data()
	if err != nil {
		return err
	}
	if _, err = w.Write(message); err != nil {
		return err
	}
	return w.Close()
}
