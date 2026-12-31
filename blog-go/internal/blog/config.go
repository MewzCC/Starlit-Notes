package blog

import (
	"encoding/base64"
	"errors"
	"net"
	"net/url"
	"os"
	"strconv"
	"strings"
	"time"

	driver "github.com/go-sql-driver/mysql"
	"github.com/minio/minio-go/v7"
	"github.com/redis/go-redis/v9"
	"gorm.io/driver/mysql"
	"gorm.io/gorm"
	"gorm.io/gorm/logger"
)

type Config struct {
	PublicURL, IndexFile                               string
	MediaCDN, PublicBucketURL                          string
	GeoDir                                             string
	Assistant                                          assistantConfig
	Address, DSN, UploadDir, AdminEmail, AdminPassword string
	Redis                                              redis.Options
	Secret                                             []byte
	Lifetime                                           time.Duration
	Mail                                               mailConfig
	Objects                                            objectConfig
}

func mysqlDSN(raw, username, password string) (string, error) {
	u, err := url.Parse(raw)
	if err != nil || u.Scheme != "mysql" || u.Hostname() == "" || len(u.Path) < 2 || strings.Contains(u.Path[1:], "/") {
		return "", errors.New("invalid MYSQL_URL, expected mysql://host:port/database")
	}
	port := u.Port()
	if port == "" {
		port = "3306"
	}
	d := driver.NewConfig()
	d.User = username
	d.Passwd = password
	d.Net = "tcp"
	d.Addr = net.JoinHostPort(u.Hostname(), port)
	d.DBName = u.Path[1:]
	d.ParseTime = true
	d.Loc = time.UTC
	d.Timeout = 5 * time.Second
	d.Params = map[string]string{"charset": "utf8mb4"}
	switch strings.ToLower(u.Query().Get("tls")) {
	case "", "false":
	case "preferred":
		d.TLSConfig = "preferred"
	case "true", "required":
		d.TLSConfig = "true"
	default:
		return "", errors.New("unsupported MYSQL_URL tls")
	}
	return d.FormatDSN(), nil
}

// Parse KEY=value lines literally, including dollar signs in passwords.
func readEnv(path string) (map[string]string, error) {
	raw, err := os.ReadFile(path)
	if err != nil {
		return nil, err
	}
	values := map[string]string{}
	for _, line := range strings.Split(strings.TrimPrefix(string(raw), "\ufeff"), "\n") {
		line = strings.TrimSpace(line)
		if strings.HasPrefix(line, "#") {
			continue
		}
		k, v, ok := strings.Cut(line, "=")
		k, v = strings.TrimSpace(k), strings.TrimSpace(v)
		if !ok || k == "" {
			continue
		}
		if len(v) >= 2 && (v[0] == '"' || v[0] == '\'') && v[len(v)-1] == v[0] {
			v = v[1 : len(v)-1]
		}
		values[k] = v
	}
	return values, nil
}

func loadEnv() (func(string) string, error) {
	path := os.Getenv("BLOG_ENV_FILE")
	if path == "" {
		path = ".env"
	}
	values, err := readEnv(path)
	if err != nil && (!os.IsNotExist(err) || os.Getenv("BLOG_ENV_FILE") != "") {
		return nil, err
	}
	get := func(key string) string {
		if v, ok := os.LookupEnv(key); ok {
			return v
		}
		return values[key]
	}
	return get, nil
}

func LoadMySQLDSN() (string, error) {
	get, err := loadEnv()
	if err != nil {
		return "", err
	}
	return mysqlDSN(get("MYSQL_URL"), get("MYSQL_USERNAME"), get("MYSQL_PASSWORD"))
}

func LoadConfig() (Config, error) {
	var c Config
	get, err := loadEnv()
	if err != nil {
		return c, err
	}
	env := func(key, fallback string) string {
		if v := get(key); v != "" {
			return v
		}
		return fallback
	}
	c.DSN, err = mysqlDSN(get("MYSQL_URL"), get("MYSQL_USERNAME"), get("MYSQL_PASSWORD"))
	if err != nil {
		return c, err
	}
	c.Secret, err = base64.RawStdEncoding.DecodeString(strings.TrimRight(get("JWT_SECRET"), "="))
	if err != nil || len(c.Secret) < 32 {
		return c, errors.New("JWT_SECRET must be a base64 key of at least 32 bytes")
	}
	h, err := strconv.Atoi(env("JWT_EXPIRATION_HOURS", "72"))
	if err != nil || h < 1 || h > 2562047 {
		return c, errors.New("invalid JWT_EXPIRATION_HOURS")
	}
	c.Lifetime = time.Duration(h) * time.Hour
	c.GeoDir = env("IP2REGION_DIR", ".")
	c.Address = net.JoinHostPort(get("SERVER_HOST"), env("SERVER_PORT", "8080"))
	c.AdminEmail = env("DEFAULT_ADMIN_EMAIL", "admin@example.com")
	c.AdminPassword = get("DEFAULT_ADMIN_PASSWORD")
	c.UploadDir = env("UPLOAD_DIR", "uploads")
	c.Objects = objectConfig{
		Endpoint: get("MINIO_ENDPOINT"), AccessKey: get("MINIO_ACCESS_KEY"),
		SecretKey: get("MINIO_SECRET_KEY"), Bucket: get("MINIO_BUCKET"),
		Region: env("MINIO_REGION", "us-east-1"), Secure: !strings.EqualFold(env("MINIO_SECURE", "true"), "false"),
	}
	c.IndexFile = env("BLOG_INDEX_FILE", "../blog-front/dist/index.html")
	c.MediaCDN = strings.TrimRight(get("MEDIA_CDN_URL"), "/")
	c.PublicBucketURL = strings.TrimRight(get("MINIO_PUBLIC_URL"), "/")
	for _, base := range []string{c.MediaCDN, c.PublicBucketURL} {
		if base == "" {
			continue
		}
		u, err := url.Parse(base)
		if err != nil || u.Scheme != "https" || u.Hostname() == "" || u.User != nil ||
			u.RawQuery != "" || u.ForceQuery || u.Fragment != "" || strings.ContainsAny(base, "?#\\") {
			return c, errors.New("MEDIA_CDN_URL and MINIO_PUBLIC_URL must be HTTPS base URLs without credentials, query or fragment")
		}
	}
	c.PublicURL = strings.TrimSuffix(get("BLOG_PUBLIC_URL"), "/")
	if c.PublicURL != "" && !validOrigin(c.PublicURL) {
		return c, errors.New("BLOG_PUBLIC_URL must be an HTTP(S) origin without a path")
	}
	redisDB, err := strconv.Atoi(env("REDIS_DB", "0"))
	if err != nil || redisDB < 0 {
		return c, errors.New("invalid REDIS_DB")
	}
	c.Redis = redis.Options{
		DB:          redisDB,
		Addr:        net.JoinHostPort(env("REDIS_HOST", "127.0.0.1"), env("REDIS_PORT", "6379")),
		Password:    get("REDIS_PASSWORD"),
		DialTimeout: time.Second, MaxRetries: -1, DialerRetries: 1,
	}
	c.Assistant = assistantConfig{URL: get("ASSISTANT_CHAT_URL"), Model: get("ASSISTANT_MODEL"), Key: get("ASSISTANT_API_KEY")}
	c.Mail = mailConfig{
		Host: get("MAIL_HOST"), Port: env("MAIL_PORT", "465"),
		Username: get("MAIL_USERNAME"), Password: get("MAIL_PASSWORD"),
		From: env("MAIL_FROM", get("MAIL_USERNAME")),
		Mock: strings.EqualFold(get("MAIL_DEV_MOCK_ENABLED"), "true"),
	}
	return c, nil
}

type App struct {
	kb            knowledgeBase
	islandWeather weatherCache
	cfg           Config
	db            *gorm.DB
	cache         *redis.Client
	state         authState
	geo           geoManager
	objects       *minio.Client
}

func Open(cfg Config) (*App, error) {
	if cfg.Lifetime <= 0 {
		cfg.Lifetime = 72 * time.Hour
	}
	objects, err := newObjectClient(cfg.Objects)
	if err != nil {
		return nil, err
	}
	db, err := gorm.Open(mysql.Open(cfg.DSN), &gorm.Config{Logger: logger.Default.LogMode(logger.Silent), TranslateError: true})
	if err != nil {
		return nil, err
	}
	pool, err := db.DB()
	if err != nil {
		return nil, err
	}
	pool.SetConnMaxLifetime(3 * time.Minute)
	pool.SetMaxOpenConns(25)
	pool.SetMaxIdleConns(8)
	a := &App{cfg: cfg, db: db, cache: redis.NewClient(&cfg.Redis), objects: objects}
	if err = initCategories(db); err != nil {
		a.Close()
		return nil, err
	}
	if err = initTags(db); err != nil {
		a.Close()
		return nil, err
	}
	if err = db.Exec("INSERT IGNORE INTO daily_views(view_day) VALUES (?)", viewDay()).Error; err != nil {
		a.Close()
		return nil, err
	}
	if err = a.initAdmin(); err != nil {
		a.Close()
		return nil, err
	}
	a.geo.start(cfg)
	a.kb.start(a.db)
	return a, nil
}

func (a *App) Close() {
	a.kb.stop()
	a.geo.stop()
	a.cache.Close()
	if pool, err := a.db.DB(); err == nil {
		pool.Close()
	}
}
