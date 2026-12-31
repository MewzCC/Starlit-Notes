package blog

import (
	"crypto/rand"
	"crypto/sha256"
	"errors"
	"fmt"
	"math/big"
	"net/mail"
	"strconv"
	"strings"
	"sync"
	"time"
	"unicode/utf8"

	"github.com/gin-gonic/gin"
	"github.com/redis/go-redis/v9"
	"golang.org/x/crypto/bcrypt"
	"gorm.io/gorm"
)

func now() time.Time { return time.Now().UTC().Truncate(time.Microsecond) }

// Redis stores only a digest of the bearer token, never the token itself.
func sessionKey(token string) string {
	return fmt.Sprintf("auth:session:%x", sha256.Sum256([]byte(token)))
}

func sessionValue(u *account) string {
	return fmt.Sprintf("%s:%x", u.ID, sha256.Sum256([]byte(u.PasswordHash)))
}

var renewSession = redis.NewScript(`
local user = redis.call("GET", KEYS[1])
if not user then return false end
redis.call("PEXPIRE", KEYS[1], ARGV[1])
return user
`)

func (r *request) authenticate(token string) error {
	if len(token) != 55 || !strings.HasPrefix(token, "sn_") {
		return nil
	}
	// Atomic read-and-renew, including Redis versions before GETEX was added.
	// An expired or deleted session is never recreated by a concurrent request.
	value, err := renewSession.Run(r.ctx, r.cache, []string{sessionKey(token)}, r.cfg.Lifetime.Milliseconds()).Text()
	if errors.Is(err, redis.Nil) {
		return nil
	}
	if err != nil {
		return fail(503, "登录服务暂不可用，请稍后重试")
	}
	id, _, valid := strings.Cut(value, ":")
	if !valid {
		return nil
	}
	var u account
	err = r.db.Table("users").Where("id=?", id).Take(&u).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil
	}
	if err == nil && value != sessionValue(&u) {
		_ = r.cache.Del(r.ctx, sessionKey(token)).Err()
		return nil
	}
	if err == nil && u.Status != "disabled" {
		r.user = &u
		r.token = token
	}
	return err
}

func (r *request) authResponse(u *account) (any, error) {
	p, err := profile(r.db, u)
	if err != nil {
		return nil, err
	}
	token := "sn_" + rand.Text() + rand.Text()
	if err := r.cache.Set(r.ctx, sessionKey(token), sessionValue(u), r.cfg.Lifetime).Err(); err != nil {
		return nil, fail(503, "登录服务暂不可用，请稍后重试")
	}
	r.user = u
	return gin.H{"token": token, "user": p}, nil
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
	if err := r.cache.Del(r.ctx, sessionKey(r.token)).Err(); err != nil {
		return nil, fail(503, "登录服务暂不可用，请稍后重试")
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

var consumeCode = redis.NewScript(`if redis.call("get",KEYS[1]) == ARGV[1] then return redis.call("del",KEYS[1]) else return 0 end`)

func (r *request) consume(key, code string) bool {
	n, err := consumeCode.Run(r.ctx, r.cache, []string{key}, code).Int()
	if err != nil {
		return r.state.local(key, expiring{}, code) == code
	}
	return n == 1
}

type credentials struct{ Email, Code, Password string }

const verificationCodeTTL = 10 * time.Minute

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
		result := gin.H{"delivery": "email", "debugCode": nil}
		r.message = "验证码已发送"
		if r.cfg.Mail.Mock && r.cfg.Mail.Host == "" {
			r.message = "开发环境验证码已生成"
			result = gin.H{"delivery": "mock", "debugCode": code}
		} else if err := r.cfg.Mail.send(in.Email, scene, code); err != nil {
			return nil, err
		}
		r.store("auth:code:"+scene+":"+in.Email, code, verificationCodeTTL)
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
