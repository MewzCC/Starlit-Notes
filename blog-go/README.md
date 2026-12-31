# Starlit Notes Go 服务

Go 1.26+、Gin、GORM、MySQL、Redis。业务代码按功能拆分在 [internal/blog](internal/blog)，58 个 HTTP 接口集中注册在 [http.go](internal/blog/http.go)。前端使用的类型见 [api.ts](../blog-front/src/types/api.ts)。

## 启动

以下命令在 `blog-go` 下执行，使用已有配置文件时指定其真实路径。

```powershell
$env:BLOG_ENV_FILE = 'D:\config\myblog.env'
go run ./cmd/migrate up
go run ./cmd/server
```

也可以直接运行编译产物。Windows 使用 `.\bin\blog-go.exe`，Linux 使用 `./bin/blog-go`。

```sh
go build -o bin/migrate ./cmd/migrate
go build -o bin/blog-go ./cmd/server
```

### 数据库迁移

复制 [.env.example](.env.example) 为 `.env` 并配置连接。迁移命令只读取 MySQL 配置，支持 `BLOG_ENV_FILE` 和环境变量覆盖。先创建空数据库，执行 `go run ./cmd/migrate status` 查看当前和目标版本，执行 `go run ./cmd/migrate up` 后再启动服务。Docker 镜像内命令为 `/app/migrate`，详见 [服务器部署](../deploy/README.md)。

- 空库自动执行 [全量 SQL](migrations/全量/001_schema.sql)，也可手动向空库导入这一份文件。全量末尾登记所有 Goose 版本。
- 未登记的旧库先与 [008 结构快照](migrations/baseline_008.sql) 比对。仅允许补建下表列出的缺失表。已有表不匹配或缺核心表会中止。通过后从 [009](migrations/增量/009_goose_version.sql) 开始登记，后续由 Goose 按版本升级。
- SQL 通过 `go:embed` 编译到迁移命令，修改后需重新构建。新版本按 [项目规则](../AGENTS.md) 同步全量和增量。不要用通用 Goose CLI 直接扫描旧脚本。
- 服务启动仍会补录分类、标签及当天访问记录。仅当用户表为空且设置了 `DEFAULT_ADMIN_PASSWORD` 时创建管理员，首次启动后可移除该密码。

#### 历史脚本

| 版本 | 新增表 |
| --- | --- |
| [002_categories.sql](migrations/增量/002_categories.sql) | article_categories |
| [003_tags.sql](migrations/增量/003_tags.sql) | article_tag_names |
| [004_assistant.sql](migrations/增量/004_assistant.sql) | assistant_settings |
| [005_assistant_personas.sql](migrations/增量/005_assistant_personas.sql) | assistant_personas |
| [006_image_assets.sql](migrations/增量/006_image_assets.sql) | image_assets |
| [007_daily_views.sql](migrations/增量/007_daily_views.sql) | daily_views |
| [008_operation_logs.sql](migrations/增量/008_operation_logs.sql) | operation_logs |

### 日志管理

管理员在「日志管理」按操作人、结果、日期和关键词查询。记录文章详情访问和 API 写请求，包括登录及失败尝试。留言、评论、弹幕等内容最多保留 4096 个字符。不会复制整个请求体、认证头或 AI 对话正文。来源页面仅保留协议、主机、路径及已知页面名。访客标识和来源页面由客户端提供，不能用于身份验证。日志独立保存，删除原评论不会删除日志，默认不自动清理。

IP 归属地由 [ip2region](https://github.com/lionsoul2014/ip2region) 离线估算。Docker 构建时下载并校验数据文件。本地开发请将 [IPv4 库](https://raw.githubusercontent.com/lionsoul2014/ip2region/e31db9f94e88/data/ip2region_v4.xdb) 和 [IPv6 库](https://raw.githubusercontent.com/lionsoul2014/ip2region/e31db9f94e88/data/ip2region_v6.xdb) 放到服务工作目录，或通过 `IP2REGION_DIR` 指定所在目录后重启。缺库时公网位置为「未知」。服务只接受回环地址代理覆盖的 `X-Real-IP`，其他连接使用对端地址。额外的反向代理可能使日志显示代理地址。

### 数据看板、文章和图片

管理后台默认进入数据看板。概览、热门文章和最新评论只统计当前已发布文章。阅读趋势按北京时间记录公开文章详情请求次数，从升级后首次启动当天起统计，包含后来下架或删除的文章在公开期间收到的阅读。后台编辑不计入阅读。

文章管理支持搜索、状态筛选、修改、下架、重新发布和永久删除。修改保留原作者、发布日期和审核状态。永久删除会一并删除关联评论和互动，请先备份。

图片管理支持 JPG、PNG 和 WebP，单张最大 8 MB、2400 万像素。图片可公开访问，文件保存在 UPLOAD_DIR，数据库保存名称、地址、尺寸等信息。编辑器的图库可选择已上传的图片。删除检查所有文章的正文和封面，不含本地草稿及站外引用。内置封面只读，旧的内嵌图片仍保留在文章中。

### 分类和标签管理

管理员通过 `GET /api/admin/categories` 查看所有分类和文章总数，包括空分类和未公开文章。通过 `POST /api/admin/categories` 新建，`PUT /api/admin/categories/:id` 改名，两者的请求体均为 `{"name":"分类名称"}`。删除空分类使用 `DELETE /api/admin/categories/:id`。删除有文章的分类必须通过 `?moveTo=目标分类ID` 指定接收分类，否则返回 409。转移与删除在同一个事务内完成。

公开的 `/api/meta/categories` 仍按已通过审核的文章统计。写文章时可选择空分类，手动输入的新名称在发布时自动登记。

标签管理使用相同的请求格式和权限，路径为 `/api/admin/tags` 和 `/api/admin/tags/:id`。使用 `moveTo` 合并时，已含目标标签的文章只保留一份关联，其他标签不变。管理员在编辑器按 Enter 或点添加会立即登记新标签，发布时会补录未登记的标签。`/api/meta/tags` 仅返回有已审核通过文章的标签，按文章去重计数。

## 用户管理

管理员在后台「用户管理」管理全平台账号。`GET /api/admin/users` 支持 `keyword`（昵称、邮箱或 ID）、`role`（user/admin）、`status`（active/disabled）、`page` 和 `pageSize`（最多 100），返回 `{list,total}`。`POST /api/admin/users` 创建账号，`PUT /api/admin/users/:id` 更新昵称、登录邮箱、简介、角色和状态。创建时需提供至少 8 个字符且最多 72 字节的初始密码，管理员可点击列表中的“修改密码”，通过 `PUT /api/admin/users/:id/password` 提交 `password` 和 `confirmPassword`，无需原密码。新密码至少 8 个字符、最多 72 字节，且两次输入须一致。修改后旧密码不能再用于登录，该用户全部既有会话立即失效，需使用新密码重新登录。密码经 bcrypt 哈希存储，响应和操作日志不包含密码或哈希。用户仍可通过登录页邮箱验证码找回密码。

禁用账号后，登录和已有登录态的受限请求均被拦截；恢复后可继续使用，发布内容保留。当前管理员与配置的站长账号不能变更邮箱、角色或状态。管理接口均由后端校验管理员权限，新增和修改记录写入操作日志，响应与日志不包含密码。上线前通过 `cmd/migrate up` 应用 `011_user_management.sql`；已有用户默认正常，全量建库脚本已包含版本 011。

## 兼容性说明

- 文章列表和详情均返回当前访问者的 `isLiked`、`isFavorited`；`GET /api/articles?favorited=true` 分页读取当前账号的收藏。评论和回复返回 `isLiked`、`isReported`。互动记录保存在 MySQL，刷新后按账号（登录时）或持久访客 ID（匿名时）读取；登录账号换设备仍可恢复，匿名访客清除浏览器存储后视为新访客。
- 会话绑定签发时的密码版本，每次认证核对数据库中的当前密码版本。管理员改密和邮箱验证码重置均使该用户全部旧会话立即失效，无需扫描 Redis；旧会话在下一次请求被拒绝并清理，不影响其他用户。首次部署密码版本绑定后，旧格式会话需要重新登录一次。

- `MYSQL_URL` 使用 `mysql://host:port/database` 格式，可加 `?tls=true` 启用 TLS，使用 utf8mb4，按 UTC 读写日期时间列。后台日期显示采用服务进程的本地时区。
- 保留 `Authorization: Bearer …`、`X-Visitor-Id` 和 `{code,message,data}`。文章详情同时提供 `liked/favorited` 和前端使用的 `isLiked/isFavorited`。未登录访问受限资源返回 HTTP 403。
- 登录使用 Redis 会话令牌，客户端仍以 `Authorization: Bearer …` 发送。`JWT_EXPIRATION_HOURS=72` 设置 3 天的滑动有效期：有效期内每次认证通过 Redis Lua 脚本原子校验并顺延 72 小时，连续 3 天未访问即失效。Redis 仅保存令牌摘要键 `auth:session:*` 与绑定当前密码版本的会话信息，改密后所有旧会话立即失效，登出直接删除当前会话；多端独立登录互不影响。Redis 故障时登录及携带会话的请求返回 503，不降级为绕过校验；失效会话通过 `X-Auth-Expired: 1` 通知前端清理登录态，匿名公开访问仍可用。首次升级后旧 JWT 需要重新登录。`JWT_SECRET` 保留用于其他服务端密钥派生。
- Redis 默认使用逻辑库 0，其他缓存使用 `auth:code:*`、`blog:meta:*` 及视频统计键。联调时可指定独立的 `REDIS_DB`。验证码在 Redis 故障时仍保留原有进程内暂存行为，登录会话始终以 Redis 为准。Redis 清空或未持久化重启将要求用户重新登录。
- SMTP 端口 465 使用隐式 TLS，其他端口使用 STARTTLS。服务等待 SMTP 接受邮件后才返回发送成功。仅在隔离开发环境中将 `MAIL_DEV_MOCK_ENABLED=true` 并留空 `MAIL_HOST`，此时响应会包含验证码，禁止用于公网。
- 视频单文件上限为 100 MiB，校验扩展名、MIME 和文件头。支持 GET、HEAD 和 Range 请求。统计以 MySQL 为准，Redis 保留兼容副本。

## 验证

```sh
go test ./...
go vet ./...
```

设置 `BLOG_TEST_MYSQL_DSN` 后还会运行覆盖 59 个接口的集成测试。使用专门的测试实例和具备建库、删库权限的测试账号。每次运行创建独立随机数据库，只删除本次创建的库。Redis 使用进程内测试实例，邮件使用模拟投递，上传写入临时目录。

```powershell
$env:BLOG_TEST_MYSQL_DSN = 'testuser:password@tcp(127.0.0.1:3306)/'
go test -count=1 -v ./...
```

### 纸仔和灯塔船长

默认使用公开文章检索和岛屿导览。管理员在「AI 配置」中填写兼容 Chat Completions 的服务地址、密钥和模型。地址可以是服务根地址（自动补 /v1）、版本路径或完整的 /chat/completions 地址。只对可信服务使用密钥，远程服务建议用 HTTPS。获取模型和测试连接使用当前表单，保存后两个助手共同使用新配置。演示模式仅模拟配置和流式输出。

在「AI 配置 → 角色与提示词」中分别编辑纸仔（经典模式）和灯塔船长（海岛模式）。每位助手单独保存，恢复默认后也需保存。角色设定最多 120 字，提示词最多 4000 字。设置只作用于后续模型请求，站内检索、固定导航和原文摘录继续在本地处理。提示词会发给模型服务，请勿写入密码、密钥或私人资料。

未保存过后台配置时，沿用 ASSISTANT_CHAT_URL、ASSISTANT_MODEL 和可选的 ASSISTANT_API_KEY 环境变量。保存后以数据库为准，密钥由服务端通过 JWT_SECRET 派生的独立密钥加密。轮换 JWT_SECRET 后需重新输入 API Key。切换接口地址时需要重新输入或清除旧密钥。

启用后，`POST /api/assistant/chat` 将当前问题、当前会话问答、访问者时区和最多三篇公开文章的节选发给配置的服务，访客的账号资料、草稿及密钥不会拼入提示。普通问题无需命中站内资料，简单日期和星期问题按访问者时区直接回答。管理后台「AI 配置 → 模型服务」可设置上下文容量（`contextTokens`），纸仔和灯塔船长共用。留空或 0 为自动模式。手动模式填 4096 至 16777216 的整数，例如 1000000。系统按每 4 个 ASCII 字符或每个非 ASCII 字符约 1 token 估算，扣除系统提示、参考资料、当前提问和 2000 个回复 token，再从最近的完整问答开始保留。手动值只限制附带的历史，必要提示和当前问题始终保留，实际分词由模型决定。自动模式下历史不按轮数截断，在接口 16 MiB 请求体限制内优先发送完整会话（前端为历史预留 15 MiB）。若模型明确返回上下文超限，逐次移除较早的一半问答，最多重试四次，最后一次仅保留系统提示、当前资料和问题。调用模型需要 Redis，按与操作日志相同的客户端 IP 每分钟限 10 次。多层代理需按[部署说明](../deploy/README.md)配置可信对端，否则访客可能共享代理额度。模型不可用时退回站内检索。聊天记录只保留在当前页面内存，刷新或切换账号会清空。

### 操作日志的出口 IP 估算

镜像构建时按 Dockerfile 中固定的版本与 SHA-256 校验值下载 [MetaCubeX 数据](https://github.com/MetaCubeX/meta-rules-dat/tree/release) 和 ip2region。国家优先使用 country.mmdb，网络号与机构使用 GeoLite2-ASN.mmdb，省市与运营商使用 ip2region。两库国家冲突时不拼接省市，详情中显示不同结果。服务分类标签不作为国家名。日志列表按当前离线库重新估算，数据库中的历史位置保留，按位置搜索仍匹配原始记录。代理、VPN 和共享出口可能与访客位置不同。

本地可把 country.mmdb、GeoLite2-ASN.mmdb 和两个 xdb 放入 IP2REGION_DIR。缺少 MMDB 时自动退回 ip2region。镜像内置库固定版本。管理后台「系统设置 → IP 库管理」支持立即更新、按北京时间每天或每周一整点自动检查，默认关闭定时更新。更新后无需重启。操作日志的离线查询不向第三方发送访客 IP。海岛天气的第三方查询见下节。

This product includes GeoLite2 Data created by MaxMind, available from [MaxMind](https://www.maxmind.com/).


### 海岛真实天气与节日排期

海岛默认按访客当前请求 IP 的时区显示现实时间，并同步昼夜光影；取景面板仍可临时固定光影和调节海风。`GET /api/island/environment` 在服务端通过 [IPWho.is](https://ipwhois.io/documentation) 查询 IP 的近似城市、经纬度和 IANA 时区，再向 [Open-Meteo](https://open-meteo.com/en/docs) 查询当前天气、温度和风速。支持晴、多云、雨、雪和雾；实况为供应商的当前模型数据，非逐秒气象站观测。访客 IP 会发送给 IPWho.is，经纬度会发送给 Open-Meteo；前端不直接调用第三方，不获取 GPS，不在数据库额外保存这些定位结果。代理、VPN 的位置可能与实际所在地不同。反向代理沿用已有可信 IP 配置，不能直接信任任意来源的转发头。

需要服务器可访问以上 HTTPS 域名。每个 IP 的成功结果在内存缓存 15 分钟，失败缓存 1 分钟，最多 1024 条，外部请求有并发上限与超时。浏览器每 15 分钟刷新，失败每分钟重试。内网、本机、无法定位或供应商故障时明确显示未同步，退回设备时区，不填造天气。默认免费服务受供应商额度与非商业用途条款限制；商业部署需按供应商方案接入授权服务。请在站点隐私说明中披露上述用途。

后台「节日管理」提供春节灯笼烟花、圣诞树礼盒、生日蛋糕气球。每个排期设置名称、装饰、开始时间、IANA 时区、持续分钟数、启停和 0 至 100 的优先级；按年安排春节或生日，不假设固定公历春节日期。不同访客共享同一排期，开始时间按管理员指定时区换算为 UTC。重叠时先按优先级，再按较晚开始时间，最后按 ID 选择一个场景。持续时间结束边界不包含在生效区间内。前端每 30 秒同步排期，提前一分钟预取即将开始的活动，已获取的排期在本地准时开始、到期撤下；新建、修改、停用或删除最多需 30 秒同步。减少动态效果时保留静态装饰，停止烟花与粒子运动。

新增迁移 `012_island_holidays.sql`，通过 `cmd/migrate` 执行，遵循先迁移后启动服务的现有部署流程。全量 SQL 已同步并登记版本 12。管理接口 `/api/admin/holidays` 的增删改查均校验管理员权限；公开 `/api/island/holidays` 仅返回启用且仍有效或即将开始的排期。演示环境只在内存中模拟排期，天气面板标注未调用真实定位服务。
