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

### 静态图片返回 403

如果网页能打开但图标和封面加载失败，先在部署目录比较容器内和公网对同一图片的响应。把示例域名替换为实际站点。

```sh
docker compose exec -T blog wget -S -O /dev/null http://127.0.0.1/notes/coast-night.webp
curl -sS -o /dev/null -w '%{http_code} %{content_type}\n' https://blog.example.com/notes/coast-night.webp
```

- 容器内返回 403 时，查看 `docker compose logs --tail=100 blog` 是否有对应路径的 `Permission denied`。镜像构建时将前端发布目录设为 755、普通文件设为 644。按原流程重建并更新容器后复测。不要递归更改项目、密钥或上传目录的权限。
- 容器内返回 200 而公网返回 403 时，检查外层反向代理的静态文件匹配、访问规则和防盗链配置。两处都应返回 200 和图片对应的媒体类型。返回 HTML 通常表示请求落到了页面回退规则。

### 数据库迁移

- `status` 只读版本，未登记时显示 `tracked=false`，不能替代结构检查。对照迁移输出和 `docker compose logs --tail=100 blog` 排查。迁移失败时保留旧容器，暂停该 SHA 自动重试并告警，不更新部署记录。
- 遇到表结构差异，核对目标库、`SHOW CREATE TABLE` 和 [008 快照](../blog-go/migrations/baseline_008.sql)。确认原因并修复后再运行。禁止删表重建、手改版本或强制跳过。
- MySQL DDL 可能已部分生效。检查实际结构和数据，优先前向修复。若健康检查在容器替换后失败，旧容器可能已经停止。仅在数据库兼容时恢复旧镜像，数据库恢复须另行确认，不自动执行 Down。

## AI 接口的 HTTPS 网络路径

如果私域宿主机与博客容器请求 `https://kleeapi.duckdns.org/v1/models` 都在 TLS 握手时被公网链路重置，先用不带密钥的请求复现，再用 `curl --resolve kleeapi.duckdns.org:443:100.92.249.10 https://kleeapi.duckdns.org/v1/models` 验证 Tailscale 路径。返回 401 且证书校验通过，表示网络和 HTTPS 正常，不代表 API Key 已配置。

本服务器的 Compose 主配置为 `/opt/services/starlit-notes/compose.yaml`。在 `services.blog.extra_hosts` 中持久配置 `kleeapi.duckdns.org:100.92.249.10`，让博客容器经公网 Nginx 的 Tailscale 地址连接；请求 URL、Host、TLS SNI 和证书校验仍使用原域名。不修改宿主机 DNS、公网解析、其他服务网络或 `dialAI` 的 SSRF 检查，不使用 `-k` 或 `InsecureSkipVerify`。公网服务器的 Tailscale 地址变更时需更新映射并重建博客容器。先备份并执行 `docker compose config --quiet`，沿用同一镜像先迁移再 `up --no-build --wait` 的流程。主 Compose 文件不由现有轮询器覆盖，重建后核对 `ExtraHosts`、容器内无密钥请求 401 和后台模型/连接/流式聊天。带认证的功能验证需要管理员先保存 AI 配置，不在诊断输出中打印密钥。

## 上传文件与共用 MinIO

默认上传至 `UPLOAD_DIR`，Compose 将宿主机 `./uploads` 挂载到 `/data/uploads`。前端自带图片在镜像的 `/usr/share/nginx/html`，不属于上传文件。启用 MinIO 后，新增图片和视频写入 `MINIO_BUCKET`，数据库和公开链接仍使用 `/uploads/文件名`，由博客服务读取私有对象并提供 GET、HEAD 与 Range 响应，无需公开桶或开放 MinIO 入站端口。对象不存在时仍可读取旧的本地上传文件；MinIO 故障时返回错误，不静默改写本地存储。

复用 AIWorkmate 实例时，使用独立私有桶 `starlit-notes` 和仅授权该桶的专用账号。设置部署 `.env` 的 `MINIO_ENDPOINT`（主机:端口，不含协议）、`MINIO_ACCESS_KEY`、`MINIO_SECRET_KEY`、`MINIO_BUCKET=starlit-notes`、`MINIO_REGION=us-east-1`。Docker 私有网络 HTTP 连接设置 `MINIO_SECURE=false`；HTTPS 设置 `true`。为两个 Compose 项目的 MinIO/博客服务持久声明同一外部 Docker 网络，不使用临时容器 IP。保留 `uploads` 挂载以兼容历史文件，不自动复制或删除历史文件。共用实例不会减少照片本身的容量；不要双份复制来声称节省空间。

桶和专用账号由运维预先创建，应用启动不创建桶或修改权限。桶级允许 `s3:GetBucketLocation`、`s3:ListBucket`、`s3:ListBucketMultipartUploads`；仅对 `arn:aws:s3:::starlit-notes/*` 允许 `s3:GetObject`、`s3:PutObject`、`s3:DeleteObject`、`s3:AbortMultipartUpload`、`s3:ListMultipartUploadParts`。不授权其他桶，不给匿名读写。备份 MinIO 数据卷与凭据，保留原有 AIWorkmate 配置及数据。

配置完成后沿用成功 CI SHA 的两分钟轮询部署、同一镜像先迁移再替换容器。检查真实上传、读取、Range、删除和跨桶拒绝，确认本地目录没有新增副本。用隔离 MinIO 运行 `BLOG_TEST_MINIO_ENDPOINT`、`BLOG_TEST_MINIO_ACCESS_KEY`、`BLOG_TEST_MINIO_SECRET_KEY` 对应测试；测试账号不可指向生产。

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
