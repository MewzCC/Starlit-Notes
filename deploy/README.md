# GitHub Actions 与 Docker Compose 部署

[CI](../.github/workflows/ci.yml) 在临时 MySQL 8.4 上验证升级和容器启动，不连接生产库，也不发布镜像。仓库默认由服务器构建镜像，定时轮询器由服务器维护。以下命令从仓库根目录执行，使用 Linux、Git、`flock` 和支持 `up --wait` 的 Docker Compose v2。保留原有 Compose 项目名、配置文件、环境变量和上传目录。

## 首次启用 Goose

1. 暂停自动替换容器，备份 MySQL 并确认可恢复。记录旧容器镜像 ID、当前提交和回退方式。保留原有 `.env`、`uploads` 和密钥。新站先创建空数据库，按 [配置示例](.env.example) 设置根目录 `.env`。
2. 确认 `MYSQL_URL` 指向目标 MySQL 8 主库，账号能查看全部业务表、读写版本表并执行本次所需 DDL。先在备份恢复出的临时库演练。不要向已有库导入全量 SQL。
3. 检出通过 CI 的版本，按下一节执行部署。首次接入会严格比对 008 表结构，补齐允许缺失的历史表，并由 Goose 登记 009。已登记的 009 库仍校验业务表。新库一次执行全量 SQL。服务启动后继续补录文章分类和标签。

## 每两分钟轮询

保留现有的定时器和轮询间隔。轮询器应在同一把外层锁内完成检出、部署和状态更新。只选择本仓库 `main` 分支可信的成功 CI 提交，跳过已部署、过期或已标记失败待处理的 SHA。在干净工作区检出该次 CI 的完整 `head_sha` 后执行以下命令，`approved_sha` 由轮询器提供。

```sh
set -eu
DEPLOY_SHA="${approved_sha:?missing successful CI SHA}" sh deploy/update.sh
docker compose exec -T blog /app/migrate status
```

[update.sh](update.sh) 用文件锁避免部署重叠，并校验当前 HEAD。未传 `DEPLOY_SHA` 时保留手动 `git pull --ff-only` 行为，仅供手动更新。轮询器必须传 SHA。只有脚本成功、健康检查通过且版本符合预期时才写入已部署 SHA。保留上一版镜像，另按保留策略清理。

若轮询器自行构建或拉取镜像，保留其原有来源，确保以下两步使用同一份已验证镜像及相同 Compose 参数。迁移非零退出时立即中止。

```sh
set -eu
docker compose run --rm --no-deps -T --entrypoint /app/migrate blog up
docker compose up -d --no-build --remove-orphans --wait
```

迁移使用数据库级 MySQL 命名锁，等待上限 30 秒。镜像入口也执行一次 `up`，覆盖手动启动和重启，已应用版本不会重复执行。仅依赖入口检查时，Compose 可能已停止旧容器，因此保留替换前的独立迁移步骤。

## 故障处理

### 登录会话与 Redis

会话绑定当前密码版本。管理员修改密码或邮箱验证码重置密码后，该用户改密前签发的全部令牌在后续请求中失效。首次部署此绑定机制时，旧格式会话也需要重新登录一次。数据库结构不变，无需新增迁移。

保持 `JWT_EXPIRATION_HOURS=72`，登录会话由共享 Redis 校验，每次携带有效令牌的访问将有效期顺延 3 天。所有博客实例使用相同 Redis 实例与逻辑库。Redis 不可用时登录及会话认证返回 503，公开匿名接口继续服务；不要改为跳过校验。需要在 Redis 重启后保留登录态时，使用已有 Redis 的持久化机制；清空缓存或丢失会话数据后用户需要重新登录。

首次部署此会话版本后，旧 JWT 令牌失效，用户需要重新登录一次。本变更不增加数据库迁移，继续保留上文每两分钟轮询以及先迁移、后替换容器的部署顺序。

### 静态图片返回 403

如果网页能打开但图标和封面加载失败，先在部署目录比较容器内和公网对同一图片的响应。把示例域名替换为实际站点。

```sh
docker compose exec -T blog wget -S -O /dev/null http://127.0.0.1/notes/coast-night.webp
curl -sS -o /dev/null -w '%{http_code} %{content_type}\n' https://blog.example.com/notes/coast-night.webp
```

- 容器内返回 403 时，查看 `docker compose logs --tail=100 blog` 是否有对应路径的 `Permission denied`。镜像构建时将前端发布目录设为 755、普通文件设为 644。按原流程重建并更新容器后复测。不要递归更改项目、密钥或上传目录的权限。
- 容器内返回 200 而公网返回 403 时，检查外层反向代理的静态文件匹配、访问规则和防盗链配置。两处都应返回 200 和图片对应的媒体类型。返回 HTML 通常表示请求落到了页面回退规则。

### HTTP/3 首页或接口返回 400

对同一地址分别执行 `curl --http2` 和 `curl --http3-only`。若 HTTP/2 为 200、HTTP/3 为 400，检查公网代理的回源 Host。部分 Nginx HTTP/3 实现只解析 `:authority`，`$http_host` 可能为空；直接 `proxy_set_header Host $http_host;` 会省略回源 Host，让 HTTP/1.1 源站拒绝请求。当前公网博客配置在 http 作用域声明以下映射，并在 `/etc/nginx/snippets/starlit-proxy-common.conf` 中使用 `proxy_set_header Host $starlit_proxy_host;`。这样显式 Host（含端口）保持原值，缺失时由 `$host` 兜底。

```nginx
map $http_host $starlit_proxy_host {
    default $http_host;
    ""      $host;
}
```

备份站点及公共代理片段，`nginx -t` 通过后平滑 reload。复查 HTTP/1.1、HTTP/2、HTTP/3 首页和动态 API，以及未登录管理接口 403。无需清理浏览器账号、修改数据库、关闭 HTTPS 校验或禁用 HTTP/3；保留原有静态缓存和动态请求不缓存的规则。

### 数据库迁移

- `status` 只读版本，未登记时显示 `tracked=false`，不能替代结构检查。对照迁移输出和 `docker compose logs --tail=100 blog` 排查。迁移失败时保留旧容器，暂停该 SHA 自动重试并告警，不更新部署记录。
- 遇到表结构差异，核对目标库、`SHOW CREATE TABLE` 和 [008 快照](../blog-go/migrations/baseline_008.sql)。确认原因并修复后再运行。禁止删表重建、手改版本或强制跳过。
- MySQL DDL 可能已部分生效。检查实际结构和数据，优先前向修复。若健康检查在容器替换后失败，旧容器可能已经停止。仅在数据库兼容时恢复旧镜像，数据库恢复须另行确认，不自动执行 Down。

## AI 全站知识库

沿用两分钟轮询、先迁移再替换容器的部署流程。Goose 013 新增知识文档、文章排除、检索配置和每日统计四张表。无需新增服务、密钥或环境变量。已有站点等待自动迁移即可，勿手动导入全量 SQL。

- Go 进程启动后从 MySQL 建立内存索引。文章发布、编辑、撤回和分类标签变更会触发同步。每 10 分钟核对一次，失败后每分钟重试。多实例分别维护索引，问答返回前会复核当前文档版本及公开状态。
- 在管理后台的「知识库」检查收录数量，用「检索测试」查询一篇长文末尾的专有名词，核对片段与行号。前台点击对应引用并选择「定位原文」。后台测试不计入近七天统计，统计以 UTC 自然日汇总。
- 默认收录已发布文章，可按篇排除。新增 FAQ 或 Markdown 需主动勾选公开。不要将私密信息写入公开资料。启用对话模型后，命中片段、提问和最近两轮对话可发送给已配置的模型。问题改写默认关闭，启用后无结果时可能多一次模型调用。
- 在「知识库 → 内存监控 → 调整上限」中设置每个 Go 进程的索引缓存容量，保存检索设置即可生效。配置随现有 `knowledge_settings` 保存，旧配置默认 64 MiB，支持 0 至 4096 的整数。0 关闭分段及词频缓存，保留文档目录。每篇公开文档在目录中保留 256 B 至 8 KiB 的布隆过滤器，先排除不可能命中的文档。候选文档缓存未命中时从 MySQL 读取正文，仍参与全文排序。只有最终引用才提升缓存优先级，空间不足时按 LRU 淘汰最久未使用的文档。单篇超限时跳过缓存。调小上限可能增加数据库和 CPU 负担。
- 后台页面可见时每 30 秒采样。正文回源次数统计本次同步后检索及测试触发的正文读取请求，不含权限与版本复核。缓存用量按分段、词频数组及字符串计算，索引估算另含文档目录。服务内存使用 Linux 进程 RSS，读不到时显示 Go 运行时估算值。堆内存、索引和进程内存有重叠，不能相加。缓存上限不约束整个容器或进程，重建时新旧索引可短暂共存，仍在使用的旧索引会在请求完成后由 Go 回收。
- 没有模型时显示站内原文摘录。检索使用中文双字词、技术词、同义词和加权 BM25。分段和词频保存在内存，内容量较大时关注容器内存和重建耗时。后续可在 `blog-go/internal/blog/knowledge_search.go` 的 `passageRetriever` 接口接入混合排序，复用现有来源复核和引用逻辑。

## AI 接口的 HTTPS 网络路径

如果私域宿主机与博客容器请求 `https://kleeapi.duckdns.org/v1/models` 都在 TLS 握手时被公网链路重置，先用不带密钥的请求复现，再用 `curl --resolve kleeapi.duckdns.org:443:100.92.249.10 https://kleeapi.duckdns.org/v1/models` 验证 Tailscale 路径。返回 401 且证书校验通过，表示网络和 HTTPS 正常，不代表 API Key 已配置。

本服务器的 Compose 主配置为 `/opt/services/starlit-notes/compose.yaml`。在 `services.blog.extra_hosts` 中持久配置 `kleeapi.duckdns.org:100.92.249.10`，让博客容器经公网 Nginx 的 Tailscale 地址连接；请求 URL、Host、TLS SNI 和证书校验仍使用原域名。不修改宿主机 DNS、公网解析、其他服务网络或 `dialAI` 的 SSRF 检查，不使用 `-k` 或 `InsecureSkipVerify`。公网服务器的 Tailscale 地址变更时需更新映射并重建博客容器。先备份并执行 `docker compose config --quiet`，沿用同一镜像先迁移再 `up --no-build --wait` 的流程。主 Compose 文件不由现有轮询器覆盖，重建后核对 `ExtraHosts`、容器内无密钥请求 401 和后台模型/连接/流式聊天。带认证的功能验证需要管理员先保存 AI 配置，不在诊断输出中打印密钥。

## 上传文件与共用 MinIO

默认上传至 `UPLOAD_DIR`，Compose 将宿主机 `./uploads` 挂载到 `/data/uploads`。前端自带图片在镜像的 `/usr/share/nginx/html`，不属于上传文件。启用 MinIO 后，新增图片和视频写入 `MINIO_BUCKET`，数据库和公开链接仍使用 `/uploads/文件名`，由博客服务读取私有对象并提供 GET、HEAD 与 Range 响应，无需公开桶或开放 MinIO 入站端口。对象不存在时仍可读取旧的本地上传文件；MinIO 故障时返回错误，不静默改写本地存储。

复用 AIWorkmate 实例时，使用独立私有桶 `starlit-notes` 和仅授权该桶的专用账号。设置部署 `.env` 的 `MINIO_ENDPOINT`（主机:端口，不含协议）、`MINIO_ACCESS_KEY`、`MINIO_SECRET_KEY`、`MINIO_BUCKET=starlit-notes`、`MINIO_REGION=us-east-1`。Docker 私有网络 HTTP 连接设置 `MINIO_SECURE=false`；HTTPS 设置 `true`。为两个 Compose 项目的 MinIO/博客服务持久声明同一外部 Docker 网络，不使用临时容器 IP。保留 `uploads` 挂载以兼容历史文件，不自动复制或删除历史文件。共用实例不会减少照片本身的容量；不要双份复制来声称节省空间。

桶和专用账号由运维预先创建，应用启动不创建桶或修改权限。桶级允许 `s3:GetBucketLocation`、`s3:ListBucket`、`s3:ListBucketMultipartUploads`；仅对 `arn:aws:s3:::starlit-notes/*` 允许 `s3:GetObject`、`s3:PutObject`、`s3:DeleteObject`、`s3:AbortMultipartUpload`、`s3:ListMultipartUploadParts`。不授权其他桶，不给匿名读写。备份 MinIO 数据卷与凭据，保留原有 AIWorkmate 配置及数据。

配置完成后沿用成功 CI SHA 的两分钟轮询部署、同一镜像先迁移再替换容器。检查真实上传、读取、Range、删除和跨桶拒绝，确认本地目录没有新增副本。用隔离 MinIO 运行 `BLOG_TEST_MINIO_ENDPOINT`、`BLOG_TEST_MINIO_ACCESS_KEY`、`BLOG_TEST_MINIO_SECRET_KEY` 对应测试；测试账号不可指向生产。

## 首页与图片加速

沿用每两分钟轮询成功 CI SHA、同一镜像先迁移再替换容器的流程。默认两项 URL 留空即可使用站内优化。容器构建时用 Node 生成 Brotli 和 gzip 副本，保留原文件。带哈希的脚本和样式缓存一年，固定路径的图片和模型缓存一天。替换同名素材时在公网缓存清理对应路径，急需立即生效时同时更新文件名。

Go 对首页输出最近 20 条已审核文章的公开摘要，前端按照本机模式加载首排封面或海岛模型，内存中的列表最多复用 30 秒并重新请求。首页 HTML、鉴权、管理、流式接口、订阅和搜索收录文件不得做公共缓存。

新上传图片保留原图，生成 384 和 768 宽度上限的 WebP。只有比原图小的版本才会保存，键为 `thumb_384_image_<uuid>.jpg.webp` 等，与原图同桶或同目录。删除图片同时清理两个派生键。旧图片和没有对应缩略图的请求回退原图，不自动扫描或迁移历史数据。请求 `/uploads/image_<uuid>.jpg?w=384` 可测试。同源缓存只覆盖图片，浏览器最长一小时，共享缓存五分钟。删除后需要立即撤回时应清理两档及原图的边缘缓存。视频保持 Range 透传。

### 选择图片来源

1. 私有 MinIO 通过博客回源，推荐保留此默认设置。不要将内部地址、密钥、预签名链接填入公开变量。两个公开变量会写入 HTML。
2. 已有反向拉取 CDN 时，将 `MEDIA_CDN_URL` 设置为 HTTPS 域名或含路径前缀的基础地址。源站为博客，保留 `/notes/`、`/assets/`、`/uploads/` 路径和 `w` 参数。按查询参数及 `Vary: Accept-Encoding` 分开缓存，允许网站来源跨域 GET/HEAD 读取 GLB。仅公开素材，不代理管理页面。若 CDN 域名与博客相同，留空即可。
3. 仅在已确认允许公开访问上传图片的情况下，将 `MINIO_PUBLIC_URL` 设为该桶的外部 HTTPS 地址（包含桶名，或已映射至桶根的域名）。该地址下应能直接读取 `image_<uuid>.jpg` 和对应缩略图。两项都填写时，缩略图走 CDN，原图走桶地址。获取失败回退同源。应用不创建桶、不改匿名访问策略，不向浏览器发送 MinIO 凭据。不要给匿名用户列桶或写入权限。

### 公网 Nginx 边缘缓存

公网入口和内网 Docker 主机是两台机器。在公网 Nginx 的 `http` 块中一次性引入 [edge-http.conf](edge-http.conf)，核对其中的 Tailscale 上游地址和可写缓存目录。在博客对应的 HTTPS `server` 块里引入 [edge-media.conf](edge-media.conf)，保留现有 TLS、HTTP/2 和动态路由配置。若已有 `^~ /assets/`、`^~ /uploads/` 或同类正则，先合并冲突的匹配规则。检查并保留站点原有的安全响应头，若使用独立 CDN 域名请核对 CORS 来源。备份配置，执行 `nginx -t` 成功后再平滑重载。回滚时移除两处 include，验证配置并重载。无需开放 MinIO 端口。

连续两次执行下面的请求，第二次应看到 `X-Starlit-Edge: HIT`。首个请求若已预热也可能命中。确认传输使用 HTTP/2，Brotli 和原始响应都能正常读取，首页和 API 没有边缘命中头。

```sh
curl -fsSI -H 'Accept-Encoding: br' https://starlitnotes.duckdns.org/assets/island/archipelago.glb
curl -fsSI -H 'Accept-Encoding: identity' https://starlitnotes.duckdns.org/assets/island/archipelago.glb
curl -fsSI https://starlitnotes.duckdns.org/notes/5.webp
```

## RSS 订阅与搜索收录

当前公开地址为 `https://starlitnotes.duckdns.org`。后台 → SEO 管理 → 站点设置保存的地址优先，其次读取部署目录 .env 的 `BLOG_PUBLIC_URL`，都未设置时默认使用上述地址。其他站点请显式配置自己的地址，仅包含协议、主机和可选端口。后台保存立即生效，修改环境变量需要重建应用容器。

### 服务器 Agent 部署检查

1. 检查部署目录的 `.env`，如已有其他地址请改为 `BLOG_PUBLIC_URL=https://starlitnotes.duckdns.org`。不需要新增 GitHub Secrets。保留 GitHub Actions 验证和服务器每两分钟轮询成功 SHA 的流程。沿用 `deploy/update.sh` 先用同一镜像运行迁移，再替换容器。010 新建 seo_settings、seo_daily 两张表，不要手工执行全量 SQL。
2. 公网 HTTPS 入口经 Tailscale 转发到容器 Nginx，保留 Host、查询字符串、User-Agent 和 Referer。Nginx 可使用 `proxy_set_header Host $http_host;`。不要将公开文件回退到静态首页，不要缓存 HTML、订阅文件或管理接口。保留 /api/ 与 /uploads/ 的代理。外链检测需要应用容器能解析公网 DNS 和出站访问 HTTP/HTTPS，无需开放新的入站端口。
3. 发布后从公网检查以下返回值。登录 `/?page=admin&tab=seo` 确认站点地址，旧站地址留空。只有将来两域名均指向该服务且证书有效时再启用旧域名 301。请先核对，浏览器可能长期缓存 301。
4. 搜索平台验证由站点所有者在后台填写 meta 的 content 值，随后在各平台完成验证、提交地图。统计按 UTC 汇总，爬虫使用 User-Agent 估算，搜索来源依赖 Referer。历史数据不回填。

```sh
base=https://starlitnotes.duckdns.org
curl -fsS "$base/robots.txt" | grep -F "Sitemap: $base/sitemap.xml"
curl -fsS "$base/sitemap.xml" | grep -F "<loc>$base/</loc>"
curl -fsS "$base/rss.xml" | grep -F '<rss version="2.0">'
curl -fsS "$base/" | grep -F "rel=\"canonical\""
curl -sS -o /dev/null -w '%{http_code}\n' "$base/api/admin/seo" # 未登录预期 403
```

完整部署由 Nginx 提供静态资源，Go 读取镜像内的 `/usr/share/nginx/html/index.html` 并为首页和公开文章生成首屏 HTML。自建反向代理请保留查询参数，将 `/`、`/index.html`、`/rss.xml`、`/sitemap.xml` 和 `/robots.txt` 转发至应用。不要将不同查询参数的网页缓存为同一份 HTML。纯静态演示站不提供这些后端能力。

- 归档页的 RSS 订阅链接指向 `/rss.xml`，提供最新 20 篇公开文章的摘要。
- 检查 `/robots.txt` 中的站点地图地址。确认 `/sitemap.xml` 中的首页和文章链接使用正式域名，当前单文件最多包含 49,999 篇文章。
- 打开公开文章的网页源代码，核对标题、摘要、canonical、分享封面与 BlogPosting 数据。确认后可在搜索引擎站长平台验证域名并提交站点地图。
- 换域名时调整公开地址并在旧站保留 301 跳转，保留原路径和查询参数，包括 RSS 地址和文章 ID。无法保留旧站时需通知订阅者更换地址。

## 通过可信代理恢复访客 IP

容器默认忽略客户端传入的 IP 头。星夜随笔当前链路中，公网 Nginx 必须用 `proxy_set_header X-Real-IP $remote_addr;` 覆盖客户端提供的值。中间的四层转发器保留此头，Docker 发布端口让容器看到的 TCP 对端变成桥接网关。容器只信任配置的单个 IPv4 对端，使用 Nginx realip 模块处理 IPv4 或 IPv6 访客地址，再覆盖传给 Go 的两个 IP 头。Go 只接受回环代理设置的 X-Real-IP，操作日志和 AI 每分钟额度使用同一地址。不使用 X-Forwarded-For 左端值。

部署前确认博客发布端口仍只绑定宿主机回环，Tailscale 转发仍只放行公网入口，宿主机本地进程可信。不可在任意客户端都能通过同一网关直连的场景启用。保留服务器现有 Compose 文件和覆盖参数，勿直接用示例端口映射替换线上配置。

在服务器部署环境中设置以下变量，确保 Compose 将它传入 blog 容器。适用于已确认对端为该网关的环境，其他部署默认留空。

```dotenv
BLOG_TRUSTED_PROXY_IP=172.21.0.1
```

保留两分钟轮询及先迁移后替换容器的顺序。配置由容器入口脚本生成，更新环境变量需重建容器。发布后按实际 Compose 参数检查。

```sh
docker compose exec -T blog nginx -t
docker compose exec -T blog cat /etc/nginx/conf.d/blog-realip.conf
docker compose port blog 80
```

确认只信任 172.21.0.1，端口仍为 127.0.0.1:18893。从手机移动网络及其他网络分别打开公开文章，核对新增操作日志与公网入口同次请求的地址。若不一致，先检查入口是否覆盖 X-Real-IP、容器实际对端是否变化。不要信任整个 Docker 网段。留空并重建可关闭此功能。历史日志保持原样。

## IP 库管理

管理员进入「系统设置 → IP 库管理」，可立即更新，或打开定时自动更新、选择每天或每周一的北京时间整点，点击「保存计划」。默认关闭，建议每周一 03:00。调度在博客进程内执行，每分钟检查一次，停机错过的任务会在启动后补跑一次。手动与定时任务互斥。

- 内置版本来自镜像。运行时从 MetaCubeX/meta-rules-dat 的 release 分支获取国家及 ASN 库，从 lionsoul2014/ip2region 的 master 分支获取 IPv4 和 IPv6 库。仅需容器可通过 HTTPS 访问 raw.githubusercontent.com，无需部署额外定时器或 GitHub 密钥。
- 版本由文件内的构建日期与 SHA-256 前八位组成。最近检查记录一次任务结束的时间，最后更新仅在成功切换到新文件时改变。旧版本、文件异常或下载失败时保留原库。
- 计划、当前版本和下载文件写入容器 `/data/uploads/.ipdb`（本地开发为 `UPLOAD_DIR` 下的 `.ipdb`）。即便媒体存到 MinIO，仍须保留该目录的本地可写持久卷。现有仓库 Compose 已挂载此目录的父目录。不要把此目录当作未引用图片清理。建议预留 200 MB 磁盘空间供当前版本及下载临时文件使用。
- 按单个博客实例部署。部署完成后可手动检查一次，核对四项版本与最近检查时间。无需修改数据库表结构、代理或两分钟轮询流程。
