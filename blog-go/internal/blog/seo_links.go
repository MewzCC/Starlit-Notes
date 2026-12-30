package blog

import (
	"context"
	"errors"
	"net"
	"net/http"
	"net/netip"
	"net/url"
	"regexp"
	"strconv"
	"strings"
	"sync"
	"time"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
)

// Limit the checker to public HTTP destinations, including every redirect.
// Dial the checked IP directly so a second DNS lookup cannot change the target.
func publicAddress(ip netip.Addr) bool {
	ip = ip.Unmap()
	if !ip.IsGlobalUnicast() || ip.IsPrivate() || ip.IsLoopback() {
		return false
	}
	if ip.Is6() && !netip.MustParsePrefix("2000::/3").Contains(ip) {
		return false
	}
	for _, cidr := range []string{"0.0.0.0/8", "100.64.0.0/10", "192.0.0.0/24", "192.0.2.0/24", "198.18.0.0/15", "198.51.100.0/24", "203.0.113.0/24", "240.0.0.0/4", "2001::/32", "2001:db8::/32", "2002::/16"} {
		if netip.MustParsePrefix(cidr).Contains(ip) {
			return false
		}
	}
	return true
}
func dialPublic(ctx context.Context, network, address string) (net.Conn, error) {
	host, port, err := net.SplitHostPort(address)
	if err != nil || port != "80" && port != "443" {
		return nil, errors.New("unsupported port")
	}
	ips, err := net.DefaultResolver.LookupNetIP(ctx, "ip", host)
	if err != nil {
		return nil, err
	}
	for _, ip := range ips {
		if !publicAddress(ip) {
			continue
		}
		conn, err := (&net.Dialer{Timeout: 2 * time.Second}).DialContext(ctx, network, net.JoinHostPort(ip.String(), port))
		if err == nil {
			return conn, nil
		}
	}
	return nil, errors.New("unreachable")
}

var linkClient = &http.Client{Timeout: 5 * time.Second, Transport: &http.Transport{DialContext: dialPublic, DisableKeepAlives: true, MaxResponseHeaderBytes: 65536}, CheckRedirect: func(req *http.Request, via []*http.Request) error {
	if len(via) >= 4 || req.URL.User != nil {
		return errors.New("invalid redirect")
	}
	return nil
}}

type linkResult struct {
	URL    string `json:"url"`
	Status string `json:"status"`
	Detail string `json:"detail"`
}

func checkLink(ctx context.Context, raw string) linkResult {
	result := linkResult{raw, "unknown", "无法访问或目标受限"}
	req, err := http.NewRequestWithContext(ctx, http.MethodHead, raw, nil)
	if err != nil || req.URL.User != nil || req.URL.Hostname() == "" {
		result.Status = "broken"
		result.Detail = "地址格式错误"
		return result
	}
	res, err := linkClient.Do(req)
	if err != nil {
		return result
	}
	res.Body.Close()
	result.Detail = "HTTP " + strconv.Itoa(res.StatusCode)
	switch {
	case res.StatusCode == 404 || res.StatusCode == 410:
		result.Status = "broken"
	case res.StatusCode >= 200 && res.StatusCode < 300:
		result.Status = "ok"
	}
	return result
}

var markdownURL = regexp.MustCompile(`\]\(\s*<?([^\s)>]+)|<(https?://[^>\s]+)>|(?m:^\s*\[[^\]]+\]:\s*<?([^\s>]+))`)
var codeSpan = regexp.MustCompile("(?s)\x60\x60\x60.*?\x60\x60\x60|\x60[^\x60]*\x60")

func articleLinks(row article, s seoSettings) []string {
	base, _ := url.Parse(articleURL(s.Origin, row.ID))
	seen := map[string]bool{}
	var links []string
	add := func(raw string) {
		if raw == "" || strings.HasPrefix(raw, "#") {
			return
		}
		u, err := base.Parse(raw)
		if err == nil {
			if u.Scheme != "http" && u.Scheme != "https" {
				return
			}
			u.Fragment = ""
			raw = u.String()
		}
		if !seen[raw] {
			seen[raw] = true
			links = append(links, raw)
		}
	}
	if row.Cover != nil {
		add(*row.Cover)
	}
	for _, match := range markdownURL.FindAllStringSubmatch(codeSpan.ReplaceAllString(row.Content, ""), -1) {
		add(match[1] + match[2] + match[3])
	}
	return links
}

// Inspect a small batch from an approved article, never arbitrary URLs supplied by the client.
func auditLinks(r *request) (any, error) {
	var row article
	err := r.db.Table("articles").Select("id,content,cover").Where("id=? AND status='APPROVED'", r.Query("id")).Take(&row).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, notFound("文章不存在")
	}
	if err != nil {
		return nil, err
	}
	s, err := r.seo(r.db)
	if err != nil {
		return nil, err
	}
	links := articleLinks(row, s)
	start, err := strconv.Atoi(r.DefaultQuery("offset", "0"))
	if err != nil || start < 0 || start > len(links) {
		return nil, bad("链接偏移无效")
	}
	batch := links[start:min(start+4, len(links))]
	results := make([]linkResult, len(batch))
	var wg sync.WaitGroup
	for i, raw := range batch {
		wg.Go(func() {
			u, err := url.Parse(raw)
			if err == nil && u.Scheme+"://"+u.Host == s.Origin && (u.Path == "/" || u.Path == "/index.html") && u.Query().Get("page") == "article" {
				var count int64
				err = r.db.Table("articles").Where("id=? AND status='APPROVED'", u.Query().Get("id")).Count(&count).Error
				switch {
				case err != nil:
					results[i] = linkResult{raw, "unknown", "查询失败"}
				case count == 0:
					results[i] = linkResult{raw, "broken", "文章不存在或未发布"}
				default:
					results[i] = linkResult{raw, "ok", "站内文章已发布"}
				}
				return
			}
			results[i] = checkLink(r.ctx, raw)
		})
	}
	wg.Wait()
	return gin.H{"results": results, "total": len(links)}, nil
}
