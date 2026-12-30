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

## RSS 订阅与搜索收录

在部署目录的 `.env` 中设置 `BLOG_PUBLIC_URL=https://blog.example.com`，替换为实际公开地址，仅包含协议、域名和可选端口。留空时按请求地址生成链接。使用外层 HTTPS 代理时请明确填写 HTTPS 地址，容器内部看到的协议可能是 HTTP。修改后重建应用容器使配置生效，无需修改数据库。

完整部署由 Nginx 提供静态资源，Go 读取镜像内的 `/usr/share/nginx/html/index.html` 并为首页和公开文章生成首屏 HTML。自建反向代理请保留查询参数，将 `/`、`/index.html`、`/rss.xml`、`/sitemap.xml` 和 `/robots.txt` 转发至应用。不要将不同查询参数的网页缓存为同一份 HTML。纯静态演示站不提供这些后端能力。

- 归档页的 RSS 订阅链接指向 `/rss.xml`，提供最新 20 篇公开文章的摘要。
- 检查 `/robots.txt` 中的站点地图地址。确认 `/sitemap.xml` 中的首页和文章链接使用正式域名，当前单文件最多包含 49,999 篇文章。
- 打开公开文章的网页源代码，核对标题、摘要、canonical、分享封面与 BlogPosting 数据。确认后可在搜索引擎站长平台验证域名并提交站点地图。
- 换域名时调整公开地址并在旧站保留 301 跳转，保留原路径和查询参数，包括 RSS 地址和文章 ID。无法保留旧站时需通知订阅者更换地址。
