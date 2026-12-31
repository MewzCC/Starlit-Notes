package blog

import (
	"errors"
	"net/mail"
	"strconv"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"golang.org/x/crypto/bcrypt"
	"gorm.io/gorm"
	"gorm.io/gorm/clause"
)

type managedUser struct {
	ID        string    `json:"id"`
	Name      string    `json:"name"`
	Email     string    `json:"email"`
	Bio       *string   `json:"bio"`
	Roles     string    `json:"-"`
	Role      string    `json:"role" gorm:"-"`
	Status    string    `json:"status"`
	CreatedAt time.Time `json:"createdAt"`
	UpdatedAt time.Time `json:"updatedAt"`
	Protected bool      `json:"protected" gorm:"-"`
}

func (r *request) describeUser(u *managedUser) {
	u.Role = "user"
	if (&account{Roles: u.Roles}).admin() {
		u.Role = "admin"
	}
	u.Protected = u.ID == r.user.ID || strings.EqualFold(u.Email, r.cfg.AdminEmail)
}

func managedUsers(r *request) (any, error) {
	page, _ := strconv.Atoi(r.Query("page"))
	if page < 1 {
		page = 1
	}
	if page > 1000000 {
		return nil, bad("页码过大")
	}
	size, _ := strconv.Atoi(r.Query("pageSize"))
	if size < 1 || size > 100 {
		size = 20
	}
	q := r.db.Table("users")
	if k := strings.TrimSpace(r.Query("keyword")); k != "" {
		q = q.Where("LOCATE(?,name)>0 OR LOCATE(?,email)>0 OR id=?", k, k, k)
	}
	if s := r.Query("status"); s != "" {
		if s != "active" && s != "disabled" {
			return nil, bad("用户状态不合法")
		}
		q = q.Where("status=?", s)
	}
	if role := r.Query("role"); role != "" {
		if role != "admin" && role != "user" {
			return nil, bad("用户角色不合法")
		}
		if role == "admin" {
			q = q.Where("FIND_IN_SET('admin',roles)>0")
		} else {
			q = q.Where("FIND_IN_SET('admin',roles)=0")
		}
	}
	var total int64
	if err := q.Count(&total).Error; err != nil {
		return nil, err
	}
	rows := []managedUser{}
	if err := q.Select("id,name,email,bio,roles,status,created_at,updated_at").Order("created_at DESC,id DESC").Offset((page - 1) * size).Limit(size).Scan(&rows).Error; err != nil {
		return nil, err
	}
	for i := range rows {
		r.describeUser(&rows[i])
	}
	return gin.H{"list": rows, "total": total}, nil
}

type managedUserInput struct {
	Name, Email, Role, Status, Password string
	Bio                                 string
}

func (in *managedUserInput) validate(create bool) error {
	in.Name = strings.TrimSpace(in.Name)
	in.Email = strings.ToLower(strings.TrimSpace(in.Email))
	if in.Name == "" || utf8.RuneCountInString(in.Name) > 255 {
		return bad("昵称长度须为 1 至 255 个字符")
	}
	addr, err := mail.ParseAddress(in.Email)
	if err != nil || addr.Address != in.Email || len(in.Email) > 255 {
		return bad("请输入正确的邮箱地址")
	}
	if in.Role != "user" && in.Role != "admin" {
		return bad("用户角色不合法")
	}
	if in.Status != "active" && in.Status != "disabled" {
		return bad("用户状态不合法")
	}
	if utf8.RuneCountInString(in.Bio) > 2000 {
		return bad("简介不能超过 2000 个字符")
	}
	if create && (utf8.RuneCountInString(in.Password) < 8 || len(in.Password) > 72) {
		return bad("密码至少 8 个字符且不能超过 72 字节")
	}
	if !create && in.Password != "" {
		return bad("请使用独立的修改密码功能")
	}
	return nil
}

func createManagedUser(r *request) (any, error) {
	var in managedUserInput
	if err := r.bind(&in); err != nil {
		return nil, err
	}
	if err := in.validate(true); err != nil {
		return nil, err
	}
	hash, err := bcrypt.GenerateFromPassword([]byte(in.Password), bcrypt.DefaultCost)
	if err != nil {
		return nil, err
	}
	roles := "user"
	if in.Role == "admin" {
		roles = "admin,user"
	}
	u := managedUser{ID: uuid.NewString(), Name: in.Name, Email: in.Email, Bio: &in.Bio, Roles: roles, Status: in.Status, CreatedAt: now(), UpdatedAt: now()}
	err = r.db.Exec(`INSERT INTO users(id,name,email,bio,roles,status,password_hash,avatar,socials_json,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?)`, u.ID, u.Name, u.Email, u.Bio, roles, u.Status, string(hash), "/starlit-180.png", jsonString(links{}), u.CreatedAt, u.UpdatedAt).Error
	if errors.Is(err, gorm.ErrDuplicatedKey) {
		return nil, fail(409, "该邮箱或昵称已被使用")
	}
	if err != nil {
		return nil, err
	}
	r.describeUser(&u)
	r.logContent = "新增用户：" + u.ID
	return u, nil
}

func changeManagedPassword(r *request) (any, error) {
	var in struct{ Password, ConfirmPassword string }
	if err := r.bind(&in); err != nil {
		return nil, err
	}
	if utf8.RuneCountInString(in.Password) < 8 || len(in.Password) > 72 {
		return nil, bad("密码至少 8 个字符且不能超过 72 字节")
	}
	if in.Password != in.ConfirmPassword {
		return nil, bad("两次输入的密码不一致")
	}
	var u account
	if err := r.db.Table("users").Select("id").Where("id=?", r.Param("id")).Take(&u).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, notFound("用户不存在")
		}
		return nil, err
	}
	hash, err := bcrypt.GenerateFromPassword([]byte(in.Password), bcrypt.DefaultCost)
	if err != nil {
		return nil, err
	}
	result := r.db.Table("users").Where("id=?", u.ID).Updates(map[string]any{"password_hash": string(hash), "updated_at": now()})
	if result.Error != nil {
		return nil, result.Error
	}
	if result.RowsAffected == 0 {
		return nil, notFound("用户不存在")
	}
	r.logContent = "修改用户密码：" + u.ID
	if u.ID == r.user.ID {
		r.Header("X-Auth-Expired", "1")
	}
	r.message = "密码修改成功"
	return nil, nil
}

func updateManagedUser(r *request) (any, error) {
	var in managedUserInput
	if err := r.bind(&in); err != nil {
		return nil, err
	}
	if err := in.validate(false); err != nil {
		return nil, err
	}
	var u managedUser
	err := r.db.Transaction(func(tx *gorm.DB) error {
		if err := tx.Table("users").Clauses(clause.Locking{Strength: "UPDATE"}).Where("id=?", r.Param("id")).Take(&u).Error; err != nil {
			if errors.Is(err, gorm.ErrRecordNotFound) {
				return notFound("用户不存在")
			}
			return err
		}
		r.describeUser(&u)
		if u.Protected && (in.Role != u.Role || in.Status != u.Status || in.Email != u.Email) {
			return bad("当前管理员和站长账号不能修改邮箱、角色或状态")
		}
		roles := "user"
		if in.Role == "admin" {
			roles = "admin,user"
		}
		u.Name = in.Name
		u.Email = in.Email
		u.Bio = &in.Bio
		u.Roles = roles
		u.Status = in.Status
		u.UpdatedAt = now()
		return tx.Table("users").Where("id=?", u.ID).Updates(map[string]any{"name": u.Name, "email": u.Email, "bio": in.Bio, "roles": roles, "status": u.Status, "updated_at": u.UpdatedAt}).Error
	})
	if errors.Is(err, gorm.ErrDuplicatedKey) {
		return nil, fail(409, "该邮箱或昵称已被使用")
	}
	if err != nil {
		return nil, err
	}
	r.describeUser(&u)
	r.logContent = "管理用户：" + u.ID + "，角色：" + u.Role + "，状态：" + u.Status
	return u, nil
}
