package blog

import (
	"context"
	"log/slog"
	"net/netip"
	"net/url"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/lionsoul2014/ip2region/binding/golang/xdb"
	"github.com/oschwald/maxminddb-golang/v2"
	"golang.org/x/text/language"
	"golang.org/x/text/language/display"
)

type regionDB struct {
	v4, v6       []byte
	country, asn *maxminddb.Reader
}

func loadRegions(dir string) regionDB {
	if dir == "" {
		return regionDB{}
	}
	load := func(name string) []byte {
		path := filepath.Join(dir, name)
		if err := xdb.VerifyFromFile(path); err != nil {
			slog.Warn("IP location database unavailable", "error", err)
			return nil
		}
		data, err := xdb.LoadContentFromFile(path)
		if err != nil {
			slog.Warn("cannot load IP location database", "error", err)
			return nil
		}
		return data
	}
	return regionDB{load("ip2region_v4.xdb"), load("ip2region_v6.xdb"),
		loadMMDB(dir, "country.mmdb"), loadMMDB(dir, "GeoLite2-ASN.mmdb")}
}

func loadMMDB(dir, name string) *maxminddb.Reader {
	data, err := os.ReadFile(filepath.Join(dir, name))
	if err == nil {
		var reader *maxminddb.Reader
		reader, err = maxminddb.OpenBytes(data)
		if err == nil {
			return reader
		}
	}
	slog.Warn("optional IP database unavailable", "file", name, "error", err)
	return nil
}

type ipEstimate struct {
	Location    string `json:"location"`
	Source      string `json:"source,omitempty"`
	Network     string `json:"network,omitempty"`
	Provider    string `json:"provider,omitempty"`
	Alternative string `json:"alternative,omitempty"`
}

func (db regionDB) locate(ip string) string { return db.estimate(ip).Location }

func (db regionDB) estimate(ip string) ipEstimate {
	addr, err := netip.ParseAddr(ip)
	if err != nil {
		return ipEstimate{Location: "未知"}
	}
	addr = addr.Unmap()
	if addr.IsLoopback() {
		return ipEstimate{Location: "本机"}
	}
	if addr.IsPrivate() || addr.IsLinkLocalUnicast() {
		return ipEstimate{Location: "内网"}
	}
	if netip.MustParsePrefix("100.64.0.0/10").Contains(addr) {
		return ipEstimate{Location: "共享地址"}
	}
	if !addr.IsGlobalUnicast() {
		return ipEstimate{Location: "保留地址"}
	}
	var country struct {
		Country struct {
			Code string `maxminddb:"iso_code"`
		} `maxminddb:"country"`
	}
	if db.country != nil && db.country.Lookup(addr).Decode(&country) != nil {
		country.Country.Code = ""
	}
	result := combineRegions(country.Country.Code, db.lookupXDB(addr))
	var network struct {
		Number uint32 `maxminddb:"autonomous_system_number"`
		Name   string `maxminddb:"autonomous_system_organization"`
	}
	if db.asn != nil && db.asn.Lookup(addr).Decode(&network) == nil && network.Number != 0 {
		result.Network = "AS" + strconv.FormatUint(uint64(network.Number), 10)
		if network.Name != "" {
			result.Network += " · " + network.Name
		}
	}
	return result
}

func (db regionDB) lookupXDB(addr netip.Addr) string {
	version, data := xdb.IPv4, db.v4
	if addr.Is6() {
		version, data = xdb.IPv6, db.v6
	}
	if len(data) == 0 {
		return ""
	}
	// Searcher maintains a mutable IO counter. Share only the read-only buffer.
	s, err := xdb.NewWithBuffer(version, data)
	if err != nil {
		return ""
	}
	region, err := s.Search(addr.String())
	if err != nil {
		return ""
	}
	return region
}

// MetaCubeX also uses service labels (e.g. GOOGLE) in the ISO field.
func countryName(code string) string {
	if len(code) != 2 {
		return ""
	}
	r, err := language.ParseRegion(code)
	if err != nil || !r.IsCountry() {
		return ""
	}
	return display.Chinese.Regions().Name(r)
}

func combineRegions(code, raw string) ipEstimate {
	primary := countryName(code)
	result := ipEstimate{Location: "未知"}
	if primary != "" {
		result = ipEstimate{Location: primary, Source: "GeoLite2 Country"}
	}
	fields := strings.Split(raw, "|")
	if len(fields) != 5 {
		return result
	}
	// XDB: country, province, city, ISP, ISO. Never infer a city across country boundaries.
	if fields[0] == "Reserved" && primary == "" {
		return ipEstimate{Location: "保留地址"}
	}
	name := countryName(fields[4])
	if name == "" {
		name = fields[0]
	}
	if name == "" || name == "0" || name == "Reserved" {
		return result
	}
	parts := []string{name}
	for _, part := range fields[1:3] {
		if part != "" && part != "0" && parts[len(parts)-1] != part {
			parts = append(parts, part)
		}
	}
	if primary != "" && code != fields[4] {
		result.Alternative = strings.Join(parts, " · ")
		return result
	}
	result.Location = strings.Join(parts, " · ")
	if fields[3] != "0" {
		result.Provider = fields[3]
	}
	result.Source = "ip2region"
	if primary != "" {
		result.Source = "GeoLite2 Country + ip2region"
	}
	return result
}

type operationLog struct {
	ID        uint64      `json:"id,string"`
	CreatedAt time.Time   `json:"createdAt"`
	UserID    string      `json:"userId"`
	Actor     string      `json:"actor"`
	VisitorID string      `json:"visitorId"`
	IP        string      `json:"ip"`
	Location  string      `json:"location"`
	Estimate  *ipEstimate `json:"estimate,omitempty" gorm:"-"`
	Source    string      `json:"source"`
	UserAgent string      `json:"userAgent"`
	Action    string      `json:"action"`
	Endpoint  string      `json:"endpoint"`
	Content   string      `json:"content"`
	Status    int         `json:"status"`
}

var operationNames = map[string]string{
	"POST /admin/knowledge/documents":       "保存知识文档",
	"DELETE /admin/knowledge/documents/:id": "删除知识文档",
	"PUT /admin/knowledge/settings":         "配置知识检索",
	"POST /admin/knowledge/search":          "测试知识检索",
	"POST /admin/knowledge/sync":            "同步知识库",
	"PUT /admin/users/:id/password":         "修改用户密码",
	"POST /admin/holidays":                  "新增节日", "PUT /admin/holidays/:id": "编辑节日", "DELETE /admin/holidays/:id": "删除节日",
	"PUT /admin/ipdb": "设置 IP 库更新计划", "POST /admin/ipdb/update": "更新 IP 库",
	"POST /admin/users": "新增用户", "PUT /admin/users/:id": "管理用户",
	"POST /auth/login": "登录", "POST /auth/logout": "退出登录", "PUT /auth/me": "修改资料",
	"POST /auth/register/code": "获取注册验证码", "POST /auth/password/code": "获取重置验证码",
	"POST /auth/register": "注册", "POST /auth/password/reset": "重置密码",
	"POST /guestbook/messages": "发表留言", "POST /articles/:id/comments": "发表评论",
	"POST /comments/:id/like": "点赞评论", "POST /comments/:id/report": "举报评论", "DELETE /comments/:id": "删除评论",
	"GET /articles/:id": "阅读文章", "POST /articles/:id/like": "点赞文章", "POST /articles/:id/favorite": "收藏文章",
	"POST /articles": "发布文章", "PUT /admin/articles/:id": "编辑文章", "DELETE /admin/articles/:id": "删除文章",
	"POST /admin/articles/:id/pin": "置顶文章", "POST /admin/articles/:id/unpin": "取消置顶",
	"POST /admin/articles/:id/approve": "审核通过", "POST /admin/articles/:id/reject": "驳回文章", "POST /admin/articles/:id/unpublish": "下架文章",
	"POST /admin/images": "上传图片", "DELETE /admin/images/:id": "删除图片", "POST /upload/video": "上传视频",
	"POST /videos/:videoKey/danmaku": "发送弹幕", "POST /videos/:videoKey/events": "视频事件",
	"POST /assistant/chat": "使用 AI 助手", "PUT /admin/seo": "更新 SEO 设置", "PUT /admin/settings": "更新系统设置", "PUT /admin/ai": "更新 AI 配置",
	"POST /admin/ai/models": "获取模型", "POST /admin/ai/test": "测试 AI", "PUT /admin/ai/personas/:mode": "修改 AI 角色",
	"POST /admin/categories": "新增分类", "PUT /admin/categories/:id": "修改分类", "DELETE /admin/categories/:id": "删除分类",
	"POST /admin/tags": "新增标签", "PUT /admin/tags/:id": "修改标签", "DELETE /admin/tags/:id": "删除标签",
}

func logText(s string, n int) string {
	s = strings.ToValidUTF8(s, "�")
	for i := range s {
		if n == 0 {
			return s[:i]
		}
		n--
	}
	return s
}

func logSource(raw string) string {
	u, err := url.Parse(raw)
	if err != nil || u.Host == "" || (u.Scheme != "http" && u.Scheme != "https") {
		return ""
	}
	source := u.Scheme + "://" + u.Host + u.EscapedPath()
	switch page := u.Query().Get("page"); page {
	case "home", "auth", "article", "admin", "guestbook", "profile", "editor", "plaza", "library", "experiments":
		source += "?page=" + page
	}
	return logText(source, 512)
}

func (r *request) recordOperation(start time.Time) {
	failure := recover()
	status := r.Writer.Status()
	if failure != nil {
		status = 500
		defer func() { panic(failure) }()
	}
	method := r.Request.Method + " "
	action := operationNames[method+strings.TrimPrefix(r.FullPath(), "/api")]
	if action == "" {
		action = "其他操作"
	}
	if r.cancelledReaction && status < 400 {
		action = "取消" + action
	}
	ip := r.ClientIP()
	entry := operationLog{CreatedAt: start, Actor: "游客", VisitorID: logText(r.visitor, 128), IP: logText(ip, 45),
		Location: logText(r.geo.current.Load().locate(ip), 255), Source: logSource(r.Request.Referer()), UserAgent: logText(r.Request.UserAgent(), 512),
		Action: action, Endpoint: logText(method+r.Request.URL.EscapedPath(), 512), Content: logText(r.logContent, 4096), Status: status}
	if r.user != nil {
		entry.UserID = r.user.ID
		entry.Actor = logText(r.user.Name, 128)
	}
	ctx, cancel := context.WithTimeout(context.WithoutCancel(r.ctx), 2*time.Second)
	defer cancel()
	if err := r.App.db.WithContext(ctx).Create(&entry).Error; err != nil {
		slog.Error("operation log insert failed", "action", action, "error", err)
	}
}

func operationLogs(r *request) (any, error) {
	page, err := strconv.Atoi(r.DefaultQuery("page", "1"))
	if err != nil || page < 1 || page > 10000000 {
		return nil, bad("无效页码")
	}
	q := r.db.Model(&operationLog{})
	switch r.Query("actor") {
	case "guest":
		q = q.Where("user_id = ''")
	case "user":
		q = q.Where("user_id <> ''")
	}
	switch r.Query("result") {
	case "success":
		q = q.Where("status < 400")
	case "failure":
		q = q.Where("status >= 400")
	}
	if key := strings.TrimSpace(r.Query("keyword")); key != "" {
		q = q.Where("INSTR(actor, ?) OR INSTR(user_id, ?) OR INSTR(visitor_id, ?) OR INSTR(ip, ?) OR INSTR(location, ?) OR INSTR(action, ?) OR INSTR(content, ?) OR INSTR(endpoint, ?)", key, key, key, key, key, key, key, key)
	}
	for _, field := range []string{"start", "end"} {
		if raw := r.Query(field); raw != "" {
			t, err := time.Parse(time.RFC3339, raw)
			if err != nil {
				return nil, bad("无效时间")
			}
			if field == "start" {
				q = q.Where("created_at >= ?", t.UTC())
			} else {
				q = q.Where("created_at < ?", t.UTC())
			}
		}
	}
	var total int64
	if err := q.Count(&total).Error; err != nil {
		return nil, err
	}
	rows := []operationLog{}
	err = q.Order("created_at DESC, id DESC").Offset((page - 1) * 20).Limit(20).Find(&rows).Error
	geo := r.geo.current.Load()
	for i := range rows {
		estimate := geo.estimate(rows[i].IP)
		if estimate.Location != "未知" || estimate.Network != "" {
			rows[i].Estimate = &estimate
		}
	}
	return gin.H{"list": rows, "total": total}, err
}
