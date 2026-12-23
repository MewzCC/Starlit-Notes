# Starlit Notes Go 服务

Go 1.26+、Gin、GORM、MySQL、Redis。业务代码按功能拆分在 [internal/blog](internal/blog)，34 个 HTTP 接口集中注册在 [http.go](internal/blog/http.go)。前端使用的类型见 [api.ts](../blog-front/src/types/api.ts)。

## 启动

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

- `MYSQL_URL` 使用 `mysql://host:port/database` 格式，可加 `?tls=true` 启用 TLS，使用 utf8mb4，按 UTC 读写日期时间列。后台日期显示采用服务进程的本地时区。
- 保留 `Authorization: Bearer …`、`X-Visitor-Id` 和 `{code,message,data}`。文章详情同时提供 `liked/favorited` 和前端使用的 `isLiked/isFavorited`。未登录访问受限资源返回 HTTP 403。
- Redis 默认使用逻辑库 0 和 `auth:code:*`、`auth:blacklist:*`、`blog:meta:*`、视频统计键。联调时可指定独立的 `REDIS_DB` 隔离测试数据。Redis 不可用时验证码和新登出记录仅在本进程暂存。生产环境应保持 Redis 可用，确保多个实例共享登录状态。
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
