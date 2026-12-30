package blog

import (
	"encoding/json"
	"net/url"
	"regexp"
	"strings"
	"unicode/utf8"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
)

type seoSettings struct {
	Title       string `json:"title"`
	Description string `json:"description"`
	Keywords    string `json:"keywords"`
	Google      string `json:"google"`
	Bing        string `json:"bing"`
	Baidu       string `json:"baidu"`
	Origin      string `json:"origin"`
	Previous    string `json:"previous"`
}

func (a *App) seo(db *gorm.DB) (seoSettings, error) {
	s := seoSettings{Title: siteTitle, Description: siteIntro, Origin: a.cfg.PublicURL}
	if s.Origin == "" {
		s.Origin = "https://starlitnotes.duckdns.org"
	}
	var row struct{ Settings string }
	if err := db.Table("seo_settings").Where("id=1").Find(&row).Error; err != nil {
		return s, err
	}
	if row.Settings != "" {
		if err := json.Unmarshal([]byte(row.Settings), &s); err != nil {
			return s, err
		}
	}
	return s, nil
}

var verificationToken = regexp.MustCompile(`^[a-zA-Z0-9_.=-]{0,256}$`)

func saveSEO(r *request) (any, error) {
	var s seoSettings
	if err := r.bind(&s); err != nil {
		return nil, err
	}
	s.Title = strings.TrimSpace(s.Title)
	s.Description = strings.TrimSpace(s.Description)
	if s.Title == "" || s.Description == "" || utf8.RuneCountInString(s.Title) > 100 || utf8.RuneCountInString(s.Description) > 500 || utf8.RuneCountInString(s.Keywords) > 300 {
		return nil, bad("请检查标题、描述和关键词长度")
	}
	for _, v := range []string{s.Google, s.Bing, s.Baidu} {
		if !verificationToken.MatchString(v) {
			return nil, bad("请仅填写验证标签的 content 值")
		}
	}
	s.Origin = strings.TrimSuffix(strings.TrimSpace(s.Origin), "/")
	s.Previous = strings.TrimSuffix(strings.TrimSpace(s.Previous), "/")
	if len(s.Origin) > 255 || !validOrigin(s.Origin) {
		return nil, bad("请输入完整的 HTTP 或 HTTPS 站点地址，不含路径")
	}
	if s.Previous != "" {
		if len(s.Previous) > 255 || !validOrigin(s.Previous) {
			return nil, bad("旧站地址格式错误")
		}
		old, _ := url.Parse(s.Previous)
		current, _ := url.Parse(s.Origin)
		if strings.EqualFold(old.Host, current.Host) {
			return nil, bad("新旧站点主机不能相同")
		}
	}
	err := r.db.Exec("INSERT INTO seo_settings (id,settings) VALUES (1,?) ON DUPLICATE KEY UPDATE settings=?", jsonString(s), jsonString(s)).Error
	return s, err
}

type seoCount struct {
	Kind   string `json:"kind"`
	Engine string `json:"engine"`
	Hits   int64  `json:"hits"`
}

func seoOverview(r *request) (any, error) {
	s, err := r.seo(r.db)
	if err != nil {
		return nil, err
	}
	days := 30
	if r.Query("days") == "7" {
		days = 7
	}
	counts := []seoCount{}
	if err = r.db.Table("seo_daily").Select("kind,engine,SUM(hits) AS hits").Where("day >= ?", now().AddDate(0, 0, 1-days).Format("2006-01-02")).Group("kind,engine").Order("hits DESC, engine").Find(&counts).Error; err != nil {
		return nil, err
	}
	var rows []article
	if err = r.db.Table("articles").Select("id,title,summary,cover,category").Where("status='APPROVED'").Order("publish_date DESC,id").Find(&rows).Error; err != nil {
		return nil, err
	}
	posts := make([]gin.H, 0, len(rows))
	for _, a := range rows {
		issues := []string{}
		if n := utf8.RuneCountInString(strings.TrimSpace(a.Title)); n == 0 || n > 60 {
			issues = append(issues, "标题为空或超过 60 字")
		}
		if n := utf8.RuneCountInString(strings.TrimSpace(a.Summary)); n < 30 || n > 160 {
			issues = append(issues, "摘要建议 30–160 字")
		}
		if a.Cover == nil || strings.TrimSpace(*a.Cover) == "" {
			issues = append(issues, "缺少分享封面")
		}
		if strings.TrimSpace(a.Category) == "" {
			issues = append(issues, "缺少分类")
		}
		posts = append(posts, gin.H{"id": a.ID, "title": a.Title, "issues": issues})
	}
	return gin.H{"settings": s, "counts": counts, "posts": posts}, nil
}

var searchDomains = map[string]string{"google.com": "Google", "google.com.hk": "Google", "google.co.jp": "Google", "google.co.uk": "Google", "bing.com": "Bing", "baidu.com": "百度", "sogou.com": "搜狗", "so.com": "360", "duckduckgo.com": "DuckDuckGo", "yahoo.com": "Yahoo", "yandex.com": "Yandex"}

func trafficKind(agent, ref string) (string, string) {
	agent = strings.ToLower(agent)
	for _, bot := range []string{"googlebot", "bingbot", "baiduspider", "sogou web spider", "360spider", "duckduckbot", "yandexbot", "applebot"} {
		if strings.Contains(agent, bot) {
			return "bot", bot
		}
	}
	if u, err := url.Parse(ref); err == nil && (u.Scheme == "http" || u.Scheme == "https") {
		host := strings.ToLower(u.Hostname())
		for domain, engine := range searchDomains {
			if host == domain || strings.HasSuffix(host, "."+domain) {
				return "search", engine
			}
		}
	}
	return "", ""
}

// Only aggregate public document requests. Never persist raw referrers or user agents.
func (a *App) countSEO(c *gin.Context) {
	if c.Request.Method != "GET" || c.Writer.Status() != 200 {
		return
	}
	kind, engine := trafficKind(c.Request.UserAgent(), c.Request.Referer())
	if kind == "" || kind == "search" && c.Request.URL.Path != "/" && c.Request.URL.Path != "/index.html" {
		return
	}
	if kind == "search" && c.Writer.Header().Get("X-Robots-Tag") != "" {
		return
	}
	a.db.WithContext(c.Request.Context()).Exec("INSERT INTO seo_daily(day,kind,engine,hits) VALUES (?,?,?,1) ON DUPLICATE KEY UPDATE hits=hits+1", now().Format("2006-01-02"), kind, engine)
}
