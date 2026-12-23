# Starlit Notes Go 服务

Go 1.26+、Gin、GORM、MySQL、Redis。业务代码按功能拆分在 [internal/blog](internal/blog)，34 个 HTTP 接口集中注册在 [http.go](internal/blog/http.go)。前端使用的类型见 [api.ts](../blog-front/src/types/api.ts)。

## 从 Java 切换

1. 备份数据库和上传目录。**已有库无需执行 SQL。** 服务启动时不会运行 AutoMigrate、ALTER、DELETE 或插入示例文章。旧 Java 目录里的示例 SQL 含清表语句。
2. 复用原服务的实际环境变量，或把原配置文件路径传给 `BLOG_ENV_FILE`。默认读取当前工作目录的 `.env`。系统环境变量优先。路径型配置建议用绝对路径，尤其是原来存放 MP4 和 WebM 的 `UPLOAD_DIR`。
3. 核对 MySQL 地址、Redis 实例、`DEFAULT_ADMIN_EMAIL`、`JWT_SECRET` 和时区。用户表沿用原有 BCrypt、逗号分隔角色与 JSON 社交资料。JWT 使用原 Base64 密钥以及与 JJWT 一致的 HS256、HS384 或 HS512。更换密钥会使旧令牌失效。
4. 临时暂停旧版视频事件写入，让 Java 定时任务完成落库。确认 `redis-cli LLEN video:events:queue` 为 0 并且最后一批事件已写入 MySQL，再停 Java。Go 直接在同一事务写入事件和统计，不消费旧队列。
5. 运行 Go 程序。反向代理保留 `/api/` 和 `/uploads/` 原路径，上传请求上限至少设为 101 MiB。前端开发代理默认指向本机 8080 端口。
6. 核对 `GET /api/site/settings`、`GET /api/articles?pageSize=1`、旧会话的 `GET /api/auth/me` 和已有视频播放。需要回滚时暂停写入，停 Go，使用原配置重启 Java 并切回代理。避免两个版本同时处理写请求。

### 启动

以下命令在 `blog-go` 下执行，使用已有配置文件时指定其真实路径。

```powershell
$env:BLOG_ENV_FILE = 'D:\config\myblog.env'
go run ./cmd/server
```

也可以直接运行编译产物。Windows 使用 `.\bin\blog-go.exe`，Linux 使用 `./bin/blog-go`。

```sh
go build -o bin/blog-go ./cmd/server
```

### 新建空库

在已创建的空数据库中执行 [001_schema.sql](migrations/001_schema.sql)。这个文件只包含建表语句和字符集设置。复制 [.env.example](.env.example) 为 `.env`，填入数据库、Redis、邮件和账号配置。新项目可用 `openssl rand -base64 48` 生成密钥。只有 `users` 表为空且配置了 `DEFAULT_ADMIN_PASSWORD` 才会创建首个管理员。首次启动后可移除该密码。

## 兼容性说明

- `MYSQL_URL` 支持仓库中的 `jdbc:mysql://host:port/database?...` 格式，使用 utf8mb4，按 UTC 读写原来的日期时间列。后台日期显示采用服务进程的本地时区。驱动处理 `useSSL` 和 `sslMode`，其他 JDBC 专有参数不会传给 MySQL。
- 保留 `Authorization: Bearer …`、`X-Visitor-Id` 和 `{code,message,data}`。文章详情同时提供 Java 的 `liked/favorited` 和前端使用的 `isLiked/isFavorited`。未登录访问受限资源返回 HTTP 403。
- Redis 默认沿用原服务的逻辑库 0 和 `auth:code:*`、`auth:blacklist:*`、`blog:meta:*`、视频统计键。联调时可指定独立的 `REDIS_DB` 隔离测试数据。Redis 不可用时验证码和新登出记录仅在本进程暂存。生产环境应保持 Redis 可用，确保多个实例共享登录状态。
- SMTP 端口 465 使用隐式 TLS，其他端口使用 STARTTLS。服务等待 SMTP 接受邮件后才返回发送成功。仅在隔离开发环境中将 `MAIL_DEV_MOCK_ENABLED=true` 并留空 `MAIL_HOST`，此时响应会包含验证码，禁止用于公网。
- 视频单文件上限为 100 MiB，校验扩展名、MIME 和文件头。支持 GET、HEAD 和 Range 请求。统计以 MySQL 为准，Redis 保留兼容副本。

## 验证

```sh
go test ./...
go vet ./...
```

设置 `BLOG_TEST_MYSQL_DSN` 后还会运行覆盖 34 个接口的集成测试。使用专门的测试实例和具备建库、删库权限的测试账号。每次运行创建独立随机数据库，只删除本次创建的库。Redis 使用进程内测试实例，邮件使用模拟投递，上传写入临时目录。

```powershell
$env:BLOG_TEST_MYSQL_DSN = 'testuser:password@tcp(127.0.0.1:3306)/'
go test -count=1 -v ./...
```
