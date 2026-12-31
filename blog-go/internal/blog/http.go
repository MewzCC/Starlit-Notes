package blog

import (
	"context"
	"encoding/json"
	"errors"
	"log/slog"
	"net/http"
	"strings"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
)

type request struct {
	*gin.Context
	*App
	db                      *gorm.DB
	ctx                     context.Context
	user                    *account
	visitor, token, message string
	logContent              string
	cancelledReaction       bool
}

type endpoint func(*request) (any, error)
type access int

const (
	public access = iota
	signedIn
	admin
)

type apiError struct {
	code int
	msg  string
}

func (e *apiError) Error() string     { return e.msg }
func fail(code int, msg string) error { return &apiError{code, msg} }
func bad(msg string) error            { return fail(400, msg) }
func notFound(msg string) error       { return fail(404, msg) }

func (r *request) bind(v any) error {
	r.Request.Body = http.MaxBytesReader(r.Writer, r.Request.Body, 16<<20)
	if err := r.ShouldBindJSON(v); err != nil {
		return bad("请求参数不合法")
	}
	return nil
}

func jsonString(v any) string { b, _ := json.Marshal(v); return string(b) }
func write(c *gin.Context, data any, message string, err error) {
	code := 200
	if err != nil {
		var e *apiError
		if errors.As(err, &e) {
			code, message = e.code, e.msg
		} else {
			slog.Error("request failed", "path", c.FullPath(), "error", err)
			code, message = 500, "服务器内部错误"
		}
		data = nil
	}
	c.JSON(code, gin.H{"code": code, "message": message, "data": data})
}

func (a *App) handle(level access, fn endpoint) gin.HandlerFunc {
	return func(c *gin.Context) {
		ctx := c.Request.Context()
		r := &request{Context: c, App: a, ctx: ctx, db: a.db.WithContext(ctx), visitor: c.GetHeader("X-Visitor-Id"), message: "成功"}
		if strings.TrimSpace(r.visitor) == "" {
			r.visitor = "anonymous"
		}
		if strings.HasPrefix(c.FullPath(), "/api/reading/") {
			c.Header("Cache-Control", "private, no-store")
		} else if c.Request.Method != http.MethodGet || c.FullPath() == "/api/articles/:id" {
			defer r.recordOperation(now())
		}
		if token, ok := strings.CutPrefix(c.GetHeader("Authorization"), "Bearer "); ok {
			if err := r.authenticate(token); err != nil {
				write(c, nil, "", err)
				return
			}
			if r.user == nil {
				c.Header("X-Auth-Expired", "1")
			}
		}
		if (level != public && r.user == nil) || (level == admin && !r.user.admin()) {
			write(c, nil, "", fail(403, "禁止访问"))
			return
		}
		data, err := fn(r)
		if err == nil && c.Request.Method != "GET" {
			path := c.FullPath()
			if path == "/api/articles" || strings.HasPrefix(path, "/api/admin/articles/") || strings.HasPrefix(path, "/api/admin/tags") || strings.HasPrefix(path, "/api/admin/categories") {
				a.kb.invalidate()
			}
		}
		if !c.Writer.Written() {
			write(c, data, r.message, err)
		}
	}
}

func (a *App) Router() *gin.Engine {
	g := gin.New()
	_ = g.SetTrustedProxies([]string{"127.0.0.1", "::1"})
	g.RemoteIPHeaders = []string{"X-Real-IP"}
	g.Use(gin.CustomRecovery(func(c *gin.Context, _ any) { write(c, nil, "", fail(500, "服务器内部错误")) }), func(c *gin.Context) {
		c.Header("Access-Control-Allow-Origin", "*")
		c.Header("Access-Control-Allow-Methods", "GET, HEAD, POST, PUT, DELETE, OPTIONS")
		c.Header("Access-Control-Allow-Headers", "Authorization, Content-Type, X-Visitor-Id, Range")
		c.Header("Access-Control-Expose-Headers", "*")
		if c.Request.Method == http.MethodOptions {
			c.AbortWithStatus(204)
		}
	})
	for _, path := range []string{"/", "/index.html", "/rss.xml", "/robots.txt", "/sitemap.xml"} {
		g.GET(path, a.discovery)
		g.HEAD(path, a.discovery)
	}
	api := g.Group("/api")
	api.GET("/island/environment", a.handle(public, islandEnvironment))
	api.GET("/island/holidays", a.handle(public, activeHolidays))
	api.GET("/admin/holidays", a.handle(admin, listHolidays))
	api.POST("/admin/holidays", a.handle(admin, saveHoliday))
	api.PUT("/admin/holidays/:id", a.handle(admin, saveHoliday))
	api.DELETE("/admin/holidays/:id", a.handle(admin, deleteHoliday))
	api.GET("/admin/seo", a.handle(admin, seoOverview))
	api.PUT("/admin/seo", a.handle(admin, saveSEO))
	api.GET("/admin/seo/links", a.handle(admin, auditLinks))
	api.POST("/auth/login", a.handle(public, login))
	api.POST("/auth/logout", a.handle(signedIn, logout))
	a.readingRoutes(api.Group("/reading"))
	api.GET("/notifications", a.handle(signedIn, notifications))
	api.GET("/notifications/unread", a.handle(signedIn, unreadNotifications))
	api.POST("/notifications/read", a.handle(signedIn, readNotifications))
	api.GET("/auth/me", a.handle(signedIn, me))
	api.PUT("/auth/me", a.handle(signedIn, updateMe))
	api.POST("/auth/register/code", a.handle(public, sendCode("register")))
	api.POST("/auth/password/code", a.handle(public, sendCode("password")))
	api.POST("/auth/register", a.handle(public, changePassword("register")))
	api.POST("/auth/password/reset", a.handle(public, changePassword("password")))
	api.GET("/blogger/profile", a.handle(public, blogger))
	api.GET("/site/settings", a.handle(public, settings))
	api.GET("/admin/settings", a.handle(admin, settings))
	api.GET("/admin/ipdb", a.handle(admin, geoStatus))
	api.PUT("/admin/ipdb", a.handle(admin, geoSchedule))
	api.POST("/admin/ipdb/update", a.handle(admin, geoUpdate))
	api.PUT("/admin/settings", a.handle(admin, updateSettings))
	api.GET("/admin/ai", a.handle(admin, getAI))
	api.PUT("/admin/ai", a.handle(admin, saveAI))
	api.POST("/admin/ai/models", a.handle(admin, listAIModels))
	api.GET("/admin/ai/personas", a.handle(admin, getPersonas))
	api.PUT("/admin/ai/personas/:mode", a.handle(admin, savePersona))
	api.POST("/admin/ai/test", a.handle(admin, testAI))
	api.POST("/assistant/chat", a.handle(public, assistantChat))
	api.GET("/admin/knowledge", a.handle(admin, kbOverview))
	api.GET("/admin/knowledge/memory", a.handle(admin, kbMemory))
	api.GET("/admin/knowledge/documents/:id", a.handle(admin, kbPreview))
	api.POST("/admin/knowledge/documents", a.handle(admin, kbSave))
	api.DELETE("/admin/knowledge/documents/:id", a.handle(admin, kbDelete))
	api.PUT("/admin/knowledge/settings", a.handle(admin, kbSettings))
	api.POST("/admin/knowledge/search", a.handle(admin, kbTest))
	api.POST("/admin/knowledge/sync", a.handle(admin, kbSync))
	api.GET("/articles", a.handle(public, articles))
	api.POST("/articles", a.handle(admin, saveArticle))
	api.GET("/articles/:id", a.handle(public, detail))
	api.POST("/articles/:id/like", a.handle(public, reaction("like")))
	api.POST("/articles/:id/favorite", a.handle(public, reaction("favorite")))
	api.GET("/admin/logs", a.handle(admin, operationLogs))
	api.GET("/admin/users", a.handle(admin, managedUsers))
	api.POST("/admin/users", a.handle(admin, createManagedUser))
	api.PUT("/admin/users/:id", a.handle(admin, updateManagedUser))
	api.PUT("/admin/users/:id/password", a.handle(admin, changeManagedPassword))
	api.GET("/admin/dashboard", a.handle(admin, dashboard))
	api.GET("/admin/images", a.handle(admin, listImages))
	api.POST("/admin/images", a.handle(admin, uploadImage))
	api.DELETE("/admin/images/:id", a.handle(admin, deleteImage))
	api.GET("/admin/posts", a.handle(admin, managedArticles))
	api.GET("/admin/articles/:id", a.handle(admin, func(r *request) (any, error) { return r.readArticle(r.Param("id"), false) }))
	api.PUT("/admin/articles/:id", a.handle(admin, saveArticle))
	api.DELETE("/admin/articles/:id", a.handle(admin, deleteArticle))
	api.POST("/admin/articles/:id/pin", a.handle(admin, pinArticle))
	api.POST("/admin/articles/:id/unpin", a.handle(admin, unpinArticle))
	api.POST("/admin/articles/:id/unpublish", a.handle(admin, moderate("DRAFT")))
	api.GET("/admin/articles", a.handle(admin, review))
	api.GET("/admin/categories", a.handle(admin, categories.list))
	api.POST("/admin/categories", a.handle(admin, categories.add))
	api.PUT("/admin/categories/:id", a.handle(admin, categories.rename))
	api.DELETE("/admin/categories/:id", a.handle(admin, categories.remove))
	api.GET("/admin/tags", a.handle(admin, tags.list))
	api.POST("/admin/tags", a.handle(admin, tags.add))
	api.PUT("/admin/tags/:id", a.handle(admin, tags.rename))
	api.DELETE("/admin/tags/:id", a.handle(admin, tags.remove))
	api.POST("/admin/articles/:id/approve", a.handle(admin, moderate("APPROVED")))
	api.POST("/admin/articles/:id/reject", a.handle(admin, moderate("REJECTED")))
	api.GET("/meta/categories", a.handle(public, metadata("categories")))
	api.GET("/meta/tags", a.handle(public, metadata("tags")))
	api.GET("/articles/:id/comments", a.handle(public, comments))
	api.POST("/articles/:id/comments", a.handle(public, addComment))
	api.POST("/comments/:id/like", a.handle(public, commentAction("like")))
	api.POST("/comments/:id/report", a.handle(public, commentAction("report")))
	api.DELETE("/comments/:id", a.handle(public, commentAction("delete")))
	api.GET("/guestbook/messages", a.handle(public, guestbook))
	api.POST("/guestbook/messages", a.handle(public, addGuest))
	api.POST("/upload/video", a.handle(admin, upload))
	api.GET("/videos/:videoKey/danmaku", a.handle(public, danmaku))
	api.POST("/videos/:videoKey/danmaku", a.handle(public, addDanmaku))
	api.POST("/videos/:videoKey/events", a.handle(public, videoEvent))
	api.GET("/analytics/videos", a.handle(public, analytics))
	g.GET("/uploads/:file", a.serveUpload)
	g.HEAD("/uploads/:file", a.serveUpload)
	return g
}
