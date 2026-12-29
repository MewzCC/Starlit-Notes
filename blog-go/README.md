# Starlit Notes Go 服务

Go 1.26+、Gin、GORM、MySQL、Redis。业务代码按功能拆分在 [internal/blog](internal/blog)，47 个 HTTP 接口集中注册在 [http.go](internal/blog/http.go)。前端使用的类型见 [api.ts](../blog-front/src/types/api.ts)。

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

在已创建的空数据库中执行 [001_schema.sql](migrations/全量/001_schema.sql)。全量脚本已包含分类、标签和 AI 配置表，执行后无需再导入增量。复制 [.env.example](.env.example) 为 `.env`，填入数据库、Redis、邮件和账号配置。新项目可用 `openssl rand -base64 48` 生成密钥。只有 `users` 表为空且配置了 `DEFAULT_ADMIN_PASSWORD` 才会创建首个管理员。首次启动后可移除该密码。

### 旧库增量升级

服务启动时检查缺失的表，并从已有文章补录分类和标签。有建表权限时可自动升级。手动升级请先备份数据库，在 [增量目录](migrations/增量) 按编号仅执行缺少的版本。

| 版本 | 新增表 |
| --- | --- |
| [002_categories.sql](migrations/增量/002_categories.sql) | article_categories |
| [003_tags.sql](migrations/增量/003_tags.sql) | article_tag_names |
| [004_assistant.sql](migrations/增量/004_assistant.sql) | assistant_settings |

### 分类和标签管理

管理员通过 `GET /api/admin/categories` 查看所有分类和文章总数，包括空分类和未公开文章。通过 `POST /api/admin/categories` 新建，`PUT /api/admin/categories/:id` 改名，两者的请求体均为 `{"name":"分类名称"}`。删除空分类使用 `DELETE /api/admin/categories/:id`。删除有文章的分类必须通过 `?moveTo=目标分类ID` 指定接收分类，否则返回 409。转移与删除在同一个事务内完成。

公开的 `/api/meta/categories` 仍按已通过审核的文章统计。写文章时可选择空分类，手动输入的新名称在发布时自动登记。

标签管理使用相同的请求格式和权限，路径为 `/api/admin/tags` 和 `/api/admin/tags/:id`。使用 `moveTo` 合并时，已含目标标签的文章只保留一份关联，其他标签不变。管理员在编辑器按 Enter 或点添加会立即登记新标签，发布时会补录未登记的标签。`/api/meta/tags` 仅返回有已审核通过文章的标签，按文章去重计数。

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

设置 `BLOG_TEST_MYSQL_DSN` 后还会运行覆盖 47 个接口的集成测试。使用专门的测试实例和具备建库、删库权限的测试账号。每次运行创建独立随机数据库，只删除本次创建的库。Redis 使用进程内测试实例，邮件使用模拟投递，上传写入临时目录。

```powershell
$env:BLOG_TEST_MYSQL_DSN = 'testuser:password@tcp(127.0.0.1:3306)/'
go test -count=1 -v ./...
```

### 纸仔和灯塔船长

默认使用公开文章检索和岛屿导览。管理员在「AI 配置」中填写兼容 Chat Completions 的服务地址、密钥和模型。地址可以是服务根地址（自动补 /v1）、版本路径或完整的 /chat/completions 地址。只对可信服务使用密钥，远程服务建议用 HTTPS。获取模型和测试连接使用当前表单，保存后两个助手共同使用新配置。演示模式仅模拟配置和流式输出。

未保存过后台配置时，沿用 ASSISTANT_CHAT_URL、ASSISTANT_MODEL 和可选的 ASSISTANT_API_KEY 环境变量。保存后以数据库为准，密钥由服务端通过 JWT_SECRET 派生的独立密钥加密。轮换 JWT_SECRET 后需重新输入 API Key。切换接口地址时需要重新输入或清除旧密钥。

启用后，`POST /api/assistant/chat` 将当前问题、最近两轮对话和最多三篇公开文章的节选发给配置的服务，访客的账号资料、草稿及密钥不会拼入提示。调用模型需要 Redis，按连接来源 IP 每分钟限 10 次，反代场景同一代理的访客共享额度。模型不可用时退回站内检索。聊天记录只保留在当前页面内存，刷新或切换账号会清空。
