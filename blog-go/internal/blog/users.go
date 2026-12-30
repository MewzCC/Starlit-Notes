package blog

import (
	"encoding/json"
	"errors"
	"net/url"
	"regexp"
	"slices"
	"strconv"
	"strings"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"golang.org/x/crypto/bcrypt"
	"gorm.io/gorm"
)

type account struct {
	ID, Email, Name, PasswordHash, Avatar, SocialsJSON, Roles string
	Bio                                                       *string
	Status                                                    string
}

func (u *account) roles() []string {
	roles := []string{}
	for _, s := range strings.Split(u.Roles, ",") {
		if v := strings.TrimSpace(s); v != "" {
			roles = append(roles, v)
		}
	}
	return roles
}

func (u *account) admin() bool { return u != nil && slices.Contains(u.roles(), "admin") }

type links struct {
	Github   *string `json:"github"`
	Twitter  *string `json:"twitter"`
	Bilibili *string `json:"bilibili"`
	Douyin   *string `json:"douyin"`
	Email    *string `json:"email"`
}

type stats struct {
	Articles   int `json:"articles"`
	Tags       int `json:"tags"`
	Categories int `json:"categories"`
}

func profiles(db *gorm.DB, ids []string) (map[string]gin.H, error) {
	var users []account
	if err := db.Table("users").Select("id,name,avatar,email,bio,socials_json,roles").Where("id IN ?", ids).Find(&users).Error; err != nil {
		return nil, err
	}
	var counts []struct {
		AuthorID string
		Stats    stats `gorm:"embedded"`
	}
	err := db.Raw(`SELECT a.author_id,COUNT(DISTINCT a.id) articles, COUNT(DISTINCT n.id) tags,
 COUNT(DISTINCT BINARY a.category) categories FROM articles a LEFT JOIN article_tags t ON t.article_id=a.id
 LEFT JOIN article_tag_names n ON n.name=TRIM(t.tag_name) COLLATE utf8mb4_unicode_ci
 WHERE a.author_id IN ? AND a.status='APPROVED' GROUP BY a.author_id`, ids).Scan(&counts).Error
	if err != nil {
		return nil, err
	}
	byID := map[string]stats{}
	for _, v := range counts {
		byID[v.AuthorID] = v.Stats
	}
	result := map[string]gin.H{}
	for _, u := range users {
		var social links
		_ = json.Unmarshal([]byte(u.SocialsJSON), &social)
		if social.Email == nil || strings.TrimSpace(*social.Email) == "" {
			social.Email = &u.Email
		}
		result[u.ID] = gin.H{
			"id": u.ID, "name": u.Name, "avatar": u.Avatar, "roles": u.roles(),
			"bio": u.Bio, "socials": social, "stats": byID[u.ID],
		}
	}
	return result, nil
}

func profile(db *gorm.DB, u *account) (gin.H, error) {
	rows, err := profiles(db, []string{u.ID})
	if err != nil {
		return nil, err
	}
	if rows[u.ID] == nil {
		return nil, notFound("用户不存在")
	}
	return rows[u.ID], nil
}

func me(r *request) (any, error) { return profile(r.db, r.user) }
func blogger(r *request) (any, error) {
	var u account
	err := r.db.Table("users").Where("email=?", r.cfg.AdminEmail).Take(&u).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, notFound("未找到站长账号")
	}
	if err != nil {
		return nil, err
	}
	return profile(r.db, &u)
}

func updateMe(r *request) (any, error) {
	var in struct {
		Name, Avatar string
		Bio          *string
		Socials      *links
	}
	if err := r.bind(&in); err != nil {
		return nil, err
	}
	fields := map[string]any{"updated_at": now()}
	if name := strings.TrimSpace(in.Name); name != "" {
		fields["name"] = name
	}
	if strings.TrimSpace(in.Avatar) != "" {
		fields["avatar"] = in.Avatar
	}
	if in.Bio != nil {
		fields["bio"] = *in.Bio
	}
	if in.Socials != nil {
		fields["socials_json"] = jsonString(in.Socials)
	}
	err := r.db.Table("users").Where("id=?", r.user.ID).Updates(fields).Error
	if errors.Is(err, gorm.ErrDuplicatedKey) {
		return nil, bad("昵称已存在")
	}
	if err != nil {
		return nil, err
	}
	return me(r)
}

const avatarPrefix = "https://api.dicebear.com/7.x/avataaars/svg?seed="

var invalidName = regexp.MustCompile("[^a-zA-Z0-9_]")

func (a *App) createAccount(email, password string, isAdmin bool) (*account, error) {
	hash, err := bcrypt.GenerateFromPassword([]byte(password), bcrypt.DefaultCost)
	if err != nil {
		return nil, err
	}
	base := invalidName.ReplaceAllString(strings.SplitN(email, "@", 2)[0], "")
	if base == "" {
		base = "user"
	}
	bio := "欢迎来到星夜随笔，开始记录你的想法吧。"
	roles := "user"
	if isAdmin {
		base = "Starlit Notes"
		roles = "admin,user"
		bio = "专注前端体验、后端架构与日常写作，喜欢把复杂问题讲清楚，也喜欢把普通日子记录下来。"
	}
	name := base
	for i := 1; ; i++ {
		var count int64
		if err := a.db.Table("users").Where("name=?", name).Count(&count).Error; err != nil {
			return nil, err
		}
		if count == 0 {
			break
		}
		name = base + strconv.Itoa(i)
	}
	u := account{ID: uuid.NewString(), Email: email, Name: name, Avatar: avatarPrefix + url.QueryEscape(strings.ReplaceAll(name, "_", "")), PasswordHash: string(hash), Bio: &bio, Roles: roles, SocialsJSON: jsonString(links{Email: &email})}
	if isAdmin {
		u.Avatar = "/starlit-180.png"
	}
	err = a.db.Exec(`INSERT INTO users(id,email,name,password_hash,avatar,bio,roles,socials_json,created_at,updated_at)
 VALUES(?,?,?,?,?,?,?,?,?,?)`, u.ID, u.Email, u.Name, u.PasswordHash, u.Avatar, bio, roles, u.SocialsJSON, now(), now()).Error
	if errors.Is(err, gorm.ErrDuplicatedKey) {
		return nil, bad("该邮箱或昵称已注册")
	}
	return &u, err
}

// Only bootstrap a completely empty installation. Never modify existing credentials.
func (a *App) initAdmin() error {
	var count int64
	if err := a.db.Table("users").Count(&count).Error; err != nil {
		return err
	}
	if count > 0 || a.cfg.AdminPassword == "" {
		return nil
	}
	if len(a.cfg.AdminPassword) < 8 {
		return errors.New("DEFAULT_ADMIN_PASSWORD must contain at least 8 characters")
	}
	_, err := a.createAccount(a.cfg.AdminEmail, a.cfg.AdminPassword, true)
	return err
}

type siteSettings struct {
	AIEnabled bool `json:"aiEnabled,omitempty" gorm:"-"`
	Guestbook bool `json:"enableGuestbook"`
	UserEdit  bool `json:"enableUserEdit"`
	Socials   bool `json:"enableSocials"`
}

func readSettings(db *gorm.DB) (siteSettings, error) {
	s := siteSettings{Guestbook: true, Socials: true}
	// CAST is needed for MySQL BIT(1) which the driver returns as raw bytes.
	err := db.Raw(`SELECT CAST(enable_guestbook AS UNSIGNED) guestbook,
 CAST(enable_user_edit AS UNSIGNED) user_edit,CAST(enable_socials AS UNSIGNED) socials
 FROM site_settings WHERE id=1`).Scan(&s).Error
	return s, err
}

func settings(r *request) (any, error) {
	s, err := readSettings(r.db)
	s.AIEnabled = r.aiEnabled()
	return s, err
}
func updateSettings(r *request) (any, error) {
	var s siteSettings
	if err := r.bind(&s); err != nil {
		return nil, err
	}
	err := r.db.Exec(`INSERT INTO site_settings(id,enable_guestbook,enable_user_edit,enable_socials) VALUES(1,?,?,?)
 ON DUPLICATE KEY UPDATE enable_guestbook=?,enable_user_edit=?,enable_socials=?`, s.Guestbook, s.UserEdit, s.Socials, s.Guestbook, s.UserEdit, s.Socials).Error
	s.AIEnabled = r.aiEnabled()
	return s, err
}
