<div align="center">
  <img src="blog-front/public/starlit-180.png" width="104" height="104" alt="月牙上的睡猫">
  <h1>Starlit Notes · 星夜随笔</h1>
  <p>开车去书店读一篇随笔，到邮局留一张明信片。</p>
  <p>A self-hosted blog with a drivable 3D island and a classic reading view.</p>
  <p><a href="#本地预览">本地预览</a> · <a href="#运行完整博客">运行完整博客</a> · <a href="blog-front/art/README.md">海岛制作</a> · <a href="LICENSE">MIT</a></p>
</div>

![Starlit Notes 海岛首页，九个地标分布在环岛路旁](docs/images/island.jpg)

## 两种读法

**海岛模式**把博客的九个栏目放在一座小岛上。开车到书店翻文章，在风车旁按分类找笔记，沿公路到灯塔认识作者。想直接去某一站，可以点地图或顶部导航。

**经典模式**保留文章目录、搜索、分类、标签和时间归档。两种模式读的是同一篇文章，共用评论、点赞和收藏。访客打开分享链接就能抵达对应页面。

| 海岛里的书架 | 经典阅读页 |
| :---: | :---: |
| ![岛上书架](docs/images/book.jpg) | ![带章节目录的经典文章页](docs/images/classic.jpg) |

## 本地预览

安装 Node.js 24 后运行以下命令。网页使用的 3D 模型已经随仓库提供。

```sh
git clone https://github.com/MewzCC/Starlit-Notes.git
cd Starlit-Notes/blog-front
npm ci
npm run demo -- --host 127.0.0.1 --port 4173
```

打开 [本地预览](http://127.0.0.1:4173/)。演示模式使用浏览器内的模拟数据，无需数据库或后端。请用虚构账号体验登录，演示验证码为 `123456`。刷新后文章、评论和留言恢复初始状态。

| 操作 | 按键 |
| --- | --- |
| 驾驶旅行车 | W A S D 或方向键 |
| 进入附近的站点 | E |
| 切换镜头 / 重置位置 | C / R |
| 打开取景器 | P |

手机上可直接点选地标，再从手记左上角的「目录」切换栏目。右上角可切换到经典博客。

## 运行完整博客

前端使用 React、TypeScript、Vite 和 Three.js。Go 服务通过 Gin 和 GORM 访问 MySQL，使用 Redis 管理验证码、会话黑名单与缓存。准备 Go 1.26 或更高版本、MySQL 8 和 Redis。

### 1. 准备数据库

**已有数据库只升级缺少的版本。** 先备份数据库和上传目录，按 [Go 服务说明](blog-go/README.md) 复用 JWT 密钥、时区、上传路径和 Redis 配置。服务默认补建缺失的表。若服务账号没有建表权限，请按编号执行 [增量脚本](blog-go/migrations/增量) 中尚未安装的版本。已升级至 005 版本的库依次执行 [006 图片库](blog-go/migrations/增量/006_image_assets.sql)、[007 每日阅读量](blog-go/migrations/增量/007_daily_views.sql) 和 [008 操作日志](blog-go/migrations/增量/008_operation_logs.sql)。

新安装时，在仓库根目录打开 MySQL 客户端，执行以下语句创建空库。建表脚本不导入示例文章。

```sql
CREATE DATABASE blog CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
```

### 2. 启动 Go 服务

将 [blog-go/.env.example](blog-go/.env.example) 复制为 `blog-go/.env`，填写本机配置。把密钥和密码留在本地。

| 配置项 | 用途 |
| --- | --- |
| `MYSQL_URL`、`MYSQL_USERNAME`、`MYSQL_PASSWORD` | 连接上一步创建的库或现有数据库 |
| `REDIS_HOST`、`REDIS_PORT`、`REDIS_DB`、`REDIS_PASSWORD` | 指定 Redis 实例和逻辑库 |
| `JWT_SECRET` | 新站用 `openssl rand -base64 48` 生成单行密钥 |
| `DEFAULT_ADMIN_EMAIL`、`DEFAULT_ADMIN_PASSWORD` | 首次启动且用户表为空时创建站长账号。登录后可从配置移除初始密码 |
| `MAIL_*` | 注册和找回密码需要邮件服务。仅本地调试可开启 `MAIL_DEV_MOCK_ENABLED` |
| `UPLOAD_DIR` | 保存上传文件，部署时指向持久化目录 |

在仓库根目录运行以下命令。

```sh
cd blog-go
go run ./cmd/migrate up
go run ./cmd/server
```

访问 [站点设置接口](http://127.0.0.1:8080/api/site/settings) 确认服务已启动。

### 3. 启动前端

另开终端，从仓库根目录运行以下命令。

```sh
cd blog-front
npm ci
npm run dev
```

打开 [Starlit Notes](http://localhost:3000/)。开发服务器会把 `/api/` 和 `/uploads/` 代理到本机 8080 端口。部署时将 `npm run build` 生成的 `blog-front/dist` 放在站点根目录，反向代理保留这两个路径。

## 开发与检查

| 目录 | 内容 | 验证命令 |
| --- | --- | --- |
| [blog-front](blog-front/README.md) | 两套阅读界面、登录与管理后台 | `npm test`、`npm run build`、`npm run lint` |
| [blog-front/art](blog-front/art/README.md) | Blender 原稿、模型与动画制作说明 | 在 `blog-front` 运行 `npm run verify:island` |
| [blog-go](blog-go/README.md) | 当前 API 服务、数据库结构与迁移说明 | `go test ./...`、`go vet ./...` |

Go 集成测试需要单独的 MySQL 测试实例。设置 `BLOG_TEST_MYSQL_DSN` 后运行 `go test -count=1 ./...`，测试会临时建库并在结束时删除该库。详见 [集成测试说明](blog-go/README.md#验证)。

## Docker 部署

[Dockerfile](Dockerfile) 构建单镜像：Nginx 托管前端静态文件，并把 `/api/` 和 `/uploads/` 反向代理到同容器内的 Go 服务。MySQL 和 Redis 使用外部实例，上传文件挂载在部署目录的 `./uploads`。

推送到 `main` 后，[CI](.github/workflows/ci.yml) 在前后端测试通过后构建镜像，并用临时 MySQL 和随机端口启动容器做隔离验证（检查健康状态、`/api/site/settings`、首页和上传代理）。镜像不推送到镜像仓库，也不需要任何 Secrets。

服务器上保存仓库源码即可部署：

```sh
git clone https://github.com/MewzCC/Starlit-Notes.git /opt/starlit-notes
cd /opt/starlit-notes
cp deploy/.env.example .env
# 编辑 .env：数据库、Redis、JWT_SECRET、HTTP_PORT
docker compose build blog
docker compose run --rm --no-deps -T --entrypoint /app/migrate blog up
docker compose up -d --no-build --wait
```

服务器每两分钟轮询 GitHub Actions 时，先检出通过 CI 的提交，再将该次 CI 的完整 SHA 作为 `DEPLOY_SHA` 传给 `sh deploy/update.sh`。脚本在旧容器运行期间执行 Goose，成功后替换容器并等待健康检查。首次上线前先备份数据库。详见 [部署、轮询与故障恢复](deploy/README.md)。

国内服务器访问 `proxy.golang.org` 受限时，可在 `.env` 中设置 `GOPROXY=https://goproxy.cn,direct` 和 `GOSUMDB=sum.golang.google.cn`，或构建时传入 `--build-arg GOPROXY=... --build-arg GOSUMDB=...`，无需修改 Dockerfile。

## 许可

本项目的原创代码按 [MIT License](LICENSE) 开源。第三方库和媒体素材保留各自的版权与许可。随附的许可文件见 [Three.js](blog-front/public/licenses/three-MIT.txt) 和 [Rapier](blog-front/public/licenses/rapier-Apache-2.0.txt)。
