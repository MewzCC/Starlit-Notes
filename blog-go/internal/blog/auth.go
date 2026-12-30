package blog

import (
	"crypto/rand"
	"errors"
	"math/big"
	"net/mail"
	"strconv"
	"strings"
	"sync"
	"time"
	"unicode/utf8"

	"github.com/gin-gonic/gin"
	"github.com/golang-jwt/jwt/v5"
	"github.com/redis/go-redis/v9"
	"golang.org/x/crypto/bcrypt"
	"gorm.io/gorm"
)

func now() time.Time { return time.Now().UTC().Truncate(time.Microsecond) }

// Choose the HMAC algorithm from the length of the decoded key.
func signingMethod(key []byte) *jwt.SigningMethodHMAC {
	switch {
	case len(key) >= 64:
		return jwt.SigningMethodHS512
	case len(key) >= 48:
		return jwt.SigningMethodHS384
	default:
		return jwt.SigningMethodHS256
	}
}

func (r *request) parse(token string) (jwt.MapClaims, error) {
	method := signingMethod(r.cfg.Secret)
	t, err := jwt.Parse(token, func(_ *jwt.Token) (any, error) { return r.cfg.Secret, nil }, jwt.WithValidMethods([]string{method.Alg()}), jwt.WithExpirationRequired(), jwt.WithStrictDecoding())
	if err != nil {
		return nil, err
	}
	return t.Claims.(jwt.MapClaims), nil
}

func (r *request) authenticate(token string) error {
	claims, err := r.parse(token)
	if err != nil {
		return nil
	}
	id, err := claims.GetSubject()
	if err != nil || id == "" {
		return nil
	}
	if r.blacklisted(token) {
		return nil
	}
	var u account
	err = r.db.Table("users").Where("id=?", id).Take(&u).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil
	}
	if err == nil && u.Status != "disabled" {
		r.user = &u
		r.token = token
	}
	return err
}

func (r *request) authResponse(u *account) (any, error) {
	t := now()
	token, err := jwt.NewWithClaims(signingMethod(r.cfg.Secret), jwt.MapClaims{"sub": u.ID, "email": u.Email, "roles": u.roles(), "iat": t.Unix(), "exp": t.Add(r.cfg.Lifetime).Unix(), "jti": rand.Text()}).SignedString(r.cfg.Secret)
	if err != nil {
		return nil, err
	}
	r.user = u
	p, err := profile(r.db, u)
	return gin.H{"token": token, "user": p}, err
}

func login(r *request) (any, error) {
	var in struct{ Username, Password string }
	if err := r.bind(&in); err != nil {
		return nil, err
	}
	name := strings.TrimSpace(in.Username)
	if name == "" {
		return nil, bad("请输入账号")
	}
	if strings.TrimSpace(in.Password) == "" {
		return nil, bad("请输入密码")
	}
	var u account
	err := r.db.Table("users").Where("email=?", strings.ToLower(name)).Take(&u).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		err = r.db.Table("users").Where("name=?", name).Take(&u).Error
	}
	if err != nil && !errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, err
	}
	if err != nil || bcrypt.CompareHashAndPassword([]byte(u.PasswordHash), []byte(in.Password)) != nil {
		return nil, fail(401, "账号或密码错误")
	}
	if u.Status == "disabled" {
		return nil, fail(403, "账号已被禁用，请联系管理员")
	}
	return r.authResponse(&u)
}

func logout(r *request) (any, error) {
	claims, err := r.parse(r.token)
	if err != nil {
		return nil, fail(403, "禁止访问")
	}
	exp, err := claims.GetExpirationTime()
	if err != nil {
		return nil, err
	}
	if ttl := time.Until(exp.Time); ttl > 0 {
		r.store("auth:blacklist:"+r.token, "1", ttl)
	}
	r.message = "退出成功"
	return nil, nil
}

type expiring struct {
	value string
	until time.Time
}

type authState struct {
	mu    sync.Mutex
	items map[string]expiring
}

func (s *authState) local(key string, value expiring, consume string) string {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.items == nil {
		s.items = make(map[string]expiring)
	}
	for k, v := range s.items {
		if time.Now().After(v.until) {
			delete(s.items, k)
		}
	}
	old := s.items[key].value
	if value.value != "" {
		s.items[key] = value
	} else if consume != "" && consume == old {
		delete(s.items, key)
	}
	return old
}

func (r *request) store(key, value string, ttl time.Duration) {
	if err := r.cache.Set(r.ctx, key, value, ttl).Err(); err != nil {
		r.state.local(key, expiring{value, now().Add(ttl)}, "")
	}
}

func (r *request) blacklisted(token string) bool {
	key := "auth:blacklist:" + token
	if r.state.local(key, expiring{}, "") != "" {
		return true
	}
	n, _ := r.cache.Exists(r.ctx, key).Result()
	return n != 0
}

var consumeCode = redis.NewScript(`if redis.call("get",KEYS[1]) == ARGV[1] then return redis.call("del",KEYS[1]) else return 0 end`)

func (r *request) consume(key, code string) bool {
	n, err := consumeCode.Run(r.ctx, r.cache, []string{key}, code).Int()
	if err != nil {
		return r.state.local(key, expiring{}, code) == code
	}
	return n == 1
}

type credentials struct{ Email, Code, Password string }

func (r *request) credentials(scene string) (credentials, *account, error) {
	var in credentials
	if err := r.bind(&in); err != nil {
		return in, nil, err
	}
	in.Email = strings.ToLower(strings.TrimSpace(in.Email))
	if in.Email == "" {
		return in, nil, bad("请输入邮箱地址")
	}
	if addr, err := mail.ParseAddress(in.Email); err != nil || addr.Address != in.Email || len(in.Email) > 255 {
		return in, nil, bad("请输入正确的邮箱地址")
	}
	var u account
	err := r.db.Table("users").Where("email=?", in.Email).Take(&u).Error
	if err != nil && !errors.Is(err, gorm.ErrRecordNotFound) {
		return in, nil, err
	}
	if scene == "register" && err == nil {
		return in, nil, bad("该邮箱已注册")
	}
	if scene == "password" && err != nil {
		return in, nil, notFound("该邮箱尚未注册")
	}
	return in, &u, nil
}

func sendCode(scene string) endpoint {
	return func(r *request) (any, error) {
		in, _, err := r.credentials(scene)
		if err != nil {
			return nil, err
		}
		n, err := rand.Int(rand.Reader, big.NewInt(900000))
		if err != nil {
			return nil, err
		}
		code := strconv.Itoa(int(n.Int64()) + 100000)
		subject := "博客注册验证码"
		if scene == "password" {
			subject = "博客重置密码验证码"
		}
		result := gin.H{"delivery": "email", "debugCode": nil}
		r.message = "验证码已发送"
		if r.cfg.Mail.Mock && r.cfg.Mail.Host == "" {
			r.message = "开发环境验证码已生成"
			result = gin.H{"delivery": "mock", "debugCode": code}
		} else if err := r.cfg.Mail.send(in.Email, subject, code); err != nil {
			return nil, err
		}
		r.store("auth:code:"+scene+":"+in.Email, code, 10*time.Minute)
		return result, nil
	}
}

func changePassword(scene string) endpoint {
	return func(r *request) (any, error) {
		in, u, err := r.credentials(scene)
		if err != nil {
			return nil, err
		}
		if strings.TrimSpace(in.Code) == "" {
			return nil, bad("请输入验证码")
		}
		if utf8.RuneCountInString(in.Password) < 8 {
			return nil, bad("密码长度不能少于 8 位")
		}
		if len(in.Password) > 72 {
			return nil, bad("密码长度不能超过 72 字节")
		}
		if !r.consume("auth:code:"+scene+":"+in.Email, in.Code) {
			return nil, bad("验证码错误或已过期")
		}
		if scene == "register" {
			u, err = r.createAccount(in.Email, in.Password, false)
			if err != nil {
				return nil, err
			}
			return r.authResponse(u)
		}
		hash, err := bcrypt.GenerateFromPassword([]byte(in.Password), bcrypt.DefaultCost)
		if err != nil {
			return nil, err
		}
		r.message = "密码重置成功"
		return nil, r.db.Exec("UPDATE users SET password_hash=?,updated_at=? WHERE id=?", string(hash), now(), u.ID).Error
	}
}
