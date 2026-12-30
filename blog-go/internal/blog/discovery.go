package blog

import (
	"bytes"
	"encoding/xml"
	"errors"
	"html"
	"html/template"
	"net/url"
	"os"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
)

const siteTitle = "Starlit Notes · 星夜随笔"
const siteIntro = "开车环岛，沿途读一篇技术笔记、翻一本生活手记，或在邮局留下一张明信片。"

func validOrigin(s string) bool {
	u, err := url.Parse(s)
	return err == nil && (u.Scheme == "https" || u.Scheme == "http") && u.Hostname() != "" && u.User == nil && s == u.Scheme+"://"+u.Host
}

func articleURL(base, id string) string { return base + "/?page=article&id=" + url.QueryEscape(id) }

type rssFeed struct {
	XMLName     xml.Name  `xml:"rss"`
	Version     string    `xml:"version,attr"`
	Title       string    `xml:"channel>title"`
	Link        string    `xml:"channel>link"`
	Description string    `xml:"channel>description"`
	Language    string    `xml:"channel>language"`
	Items       []rssItem `xml:"channel>item"`
}
type rssItem struct {
	Title     string `xml:"title"`
	Link      string `xml:"link"`
	ID        rssID  `xml:"guid"`
	Published string `xml:"pubDate"`
	Category  string `xml:"category"`
	Summary   string `xml:"description"`
}
type rssID struct {
	PermaLink bool   `xml:"isPermaLink,attr"`
	Value     string `xml:",chardata"`
}
type sitemap struct {
	XMLName xml.Name    `xml:"http://www.sitemaps.org/schemas/sitemap/0.9 urlset"`
	URLs    []siteEntry `xml:"url"`
}
type siteEntry struct {
	Location string `xml:"loc"`
	Modified string `xml:"lastmod,omitempty"`
}

func sendXML(c *gin.Context, mime string, doc any) {
	b, err := xml.MarshalIndent(doc, "", "  ")
	if err != nil {
		c.Status(500)
		return
	}
	c.Data(200, mime+"; charset=utf-8", append([]byte(xml.Header), b...))
}

func (a *App) discovery(c *gin.Context) {
	settings, err := a.seo(a.db.WithContext(c.Request.Context()))
	if err != nil {
		c.Status(503)
		return
	}
	base := settings.Origin
	page := c.Query("page")
	// Keep the admin and sign-in routes available to correct a migration.
	publicDocument := page == "" || page == "home" || page == "article" || c.Request.URL.Path != "/" && c.Request.URL.Path != "/index.html"
	if settings.Previous != "" && publicDocument {
		old, _ := url.Parse(settings.Previous)
		if strings.EqualFold(c.Request.Host, old.Host) {
			c.Redirect(301, base+c.Request.URL.RequestURI())
			return
		}
	}
	defer a.countSEO(c)
	c.Header("Cache-Control", "no-cache")
	if c.Request.URL.Path == "/robots.txt" {
		c.String(200, "User-agent: *\nAllow: /\nSitemap: %s/sitemap.xml\n", base)
		return
	}
	published := a.db.WithContext(c.Request.Context()).Table("articles").Where("status = ?", "APPROVED").Order("publish_date DESC, id DESC")
	if c.Request.URL.Path == "/sitemap.xml" {
		var rows []struct {
			ID        string
			UpdatedAt time.Time
		}
		if err := published.Select("id,updated_at").Limit(49999).Find(&rows).Error; err != nil {
			c.Status(503)
			return
		}
		doc := sitemap{URLs: []siteEntry{{Location: base + "/"}}}
		for _, row := range rows {
			doc.URLs = append(doc.URLs, siteEntry{articleURL(base, row.ID), row.UpdatedAt.UTC().Format(time.RFC3339)})
		}
		sendXML(c, "application/xml", doc)
		return
	}
	var rows []article
	if c.Request.URL.Path == "/rss.xml" || page == "" || page == "home" {
		if err := published.Select("id,title,summary,category,publish_date").Limit(20).Find(&rows).Error; err != nil {
			c.Status(503)
			return
		}
	}
	if c.Request.URL.Path == "/rss.xml" {
		feed := rssFeed{Version: "2.0", Title: settings.Title, Link: base + "/", Description: settings.Description, Language: "zh-CN"}
		for _, row := range rows {
			feed.Items = append(feed.Items, rssItem{row.Title, articleURL(base, row.ID), rssID{false, row.ID}, row.PublishDate.UTC().Format(time.RFC1123Z), row.Category, html.EscapeString(row.Summary)})
		}
		sendXML(c, "application/rss+xml", feed)
		return
	}

	data := publicPage{Settings: settings, Title: settings.Title, Description: settings.Description, Image: base + "/starlit-512.png", Kind: "website"}
	status := 200
	switch page {
	case "", "home":
		data.URL = base + "/"
		for _, row := range rows {
			data.Links = append(data.Links, pageLink{articleURL(base, row.ID), row.Title})
		}
	case "article":
		var row article
		err := published.Select("id,title,summary,content,cover,publish_date").Where("id = ?", c.Query("id")).Take(&row).Error
		if errors.Is(err, gorm.ErrRecordNotFound) {
			status = 404
			data.Title = "文章不存在 · 星夜随笔"
		} else if err != nil {
			c.Status(503)
			return
		} else {
			data.Title = row.Title + " · " + settings.Title
			data.URL = articleURL(base, row.ID)
			data.Description = row.Summary
			data.Kind = "article"
			data.Article = &row
			if row.Cover != nil && *row.Cover != "" {
				origin, _ := url.Parse(base)
				if img, err := origin.Parse(*row.Cover); err == nil && (img.Scheme == "https" || img.Scheme == "http") {
					data.Image = img.String()
				}
			}
		}
	}
	if data.URL == "" {
		c.Header("X-Robots-Tag", "noindex, follow")
	}
	shell, err := os.ReadFile(a.cfg.IndexFile)
	if err != nil {
		c.Status(503)
		return
	}
	out, err := data.render(string(shell))
	if err != nil {
		c.Status(500)
		return
	}
	c.Data(status, "text/html; charset=utf-8", []byte(out))
}

type pageLink struct{ URL, Title string }
type publicPage struct {
	Settings                             seoSettings
	Title, Description, Image, Kind, URL string
	Article                              *article
	Links                                []pageLink
}

var pageHead = template.Must(template.New("head").Parse(`<title>{{.Title}}</title>
<link rel="alternate" type="application/rss+xml" title="星夜随笔" href="/rss.xml">
<meta name="application-name" content="{{.Settings.Title}}">
<meta property="og:site_name" content="{{.Settings.Title}}">
{{if .Settings.Keywords}}<meta name="keywords" content="{{.Settings.Keywords}}">{{end}}
{{if .Settings.Google}}<meta name="google-site-verification" content="{{.Settings.Google}}">{{end}}
{{if .Settings.Bing}}<meta name="msvalidate.01" content="{{.Settings.Bing}}">{{end}}
{{if .Settings.Baidu}}<meta name="baidu-site-verification" content="{{.Settings.Baidu}}">{{end}}
<meta name="description" content="{{.Description}}">
<meta property="og:title" content="{{.Title}}">
<meta property="og:description" content="{{.Description}}">
<meta property="og:type" content="{{.Kind}}">
<meta property="og:image" content="{{.Image}}">
<meta name="twitter:card" content="summary_large_image">
{{if .URL}}<link rel="canonical" href="{{.URL}}">
<meta property="og:url" content="{{.URL}}">{{end}}
{{if .Article}}<script type="application/ld+json">{"@context":"https://schema.org","@type":"BlogPosting","headline":{{.Article.Title}},"description":{{.Description}},"datePublished":{{.Article.PublishDate}},"image":{{.Image}},"url":{{.URL}}}</script>{{end}}`))

var pageBody = template.Must(template.New("body").Parse(`<div id="root">{{if .Article}}<article><h1>{{.Article.Title}}</h1><div style="white-space:pre-wrap;overflow-wrap:anywhere">{{.Article.Content}}</div></article>{{else if .URL}}<main><h1>{{.Title}}</h1><p>{{.Description}}</p>{{range .Links}}<p><a href="{{.URL}}">{{.Title}}</a></p>{{end}}</main>{{end}}</div>`))

func (p publicPage) render(shell string) (string, error) {
	var head, body bytes.Buffer
	if err := pageHead.Execute(&head, p); err != nil {
		return "", err
	}
	if err := pageBody.Execute(&body, p); err != nil {
		return "", err
	}
	prefix, rest, found := strings.Cut(shell, "<!-- public-head -->")
	_, rest, end := strings.Cut(rest, "</title>")
	before, after, root := strings.Cut(rest, `<div id="root"></div>`)
	if !found || !end || !root {
		return "", errors.New("missing public page markers")
	}
	return prefix + head.String() + before + body.String() + after, nil
}
