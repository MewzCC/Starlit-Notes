# 项目开发规则

## 数据库表结构变更

每次修改数据库表结构（包括新增、删除或修改表、字段、索引、约束等）时，必须在同一次变更中完成以下两项：

1. 同步更新 `blog-go/migrations/全量/001_schema.sql`，确保新建空库只执行这一份 SQL 即可得到最新完整表结构。
2. 在 `blog-go/migrations/增量/` 下单独新增一个 SQL 文件，按现有最大版本号递增命名，格式为 `NNN_变更说明.sql`。文件只包含从上一版本升级到本次版本所需的变更，禁止将新变更追加到已有增量文件或覆盖历史脚本。

完成前核对两条路径的结果，确保空库执行全量 SQL 与上一版本数据库执行本次增量 SQL 后的表结构一致。

### Goose 自动迁移

- 冻结 `blog-go/migrations/baseline_008.sql` 和增量 `002` 至 `008`。首个 Goose 版本为 `009`。后续增量从 `010` 递增，含 `-- +goose Up`，MySQL DDL 在文件开头加 `-- +goose NO TRANSACTION`。优先编写可安全重试、兼容旧服务的变更，破坏性变更分次发布。
- 全量 SQL 仅供空库使用。末尾 `goose_db_version` 初始化必须保留 0、9 和之后所有已发布版本，每次在版本列表追加对应的 `UNION ALL SELECT N`，避免在新库重复执行增量。
- 建表和变更统一交给 `blog-go/cmd/migrate`。禁止在 HTTP 服务启动时执行 DDL、修改历史版本、跳过校验或自动降级。保留分类和标签补录等业务初始化。
- 使用独立 MySQL 8 测试实例设置 `BLOG_TEST_MYSQL_DSN`，进入 `blog-go` 执行 `go test -count=1 ./...` 和 `go vet ./...`。验证全量、旧库升级、重复执行、失败拦截以及数据保留。更新部署流程时同步维护 [部署说明](deploy/README.md)，保留两分钟轮询及先迁移后替换容器的顺序。

## 前端界面与日夜主题

在本仓库新增、修改、修复、评审或设计博客前台、管理后台、编辑器、海岛、弹窗、图表或 AI 助手界面时，开始前自动使用项目技能 `$starlit-blog-ui`。如果当前工具没有自动发现该技能，直接读取并遵循 [SKILL.md](.agents/skills/starlit-blog-ui/SKILL.md) 及其中对应的组件和主题参考。纯后端任务无需加载界面技能。

- 新增和改动的组件同时适配日间、夜间、桌面及手机。使用当前作用域的主题变量，按技能检查长内容、窄屏和交互状态。
- 修改共享主题变量后，在仓库根目录执行 `node .agents/skills/starlit-blog-ui/scripts/theme-map.mjs --write`，再执行 `node .agents/skills/starlit-blog-ui/scripts/theme-map.mjs` 核对。新增主题作用域或修改通用组件规范时同步维护技能参考。
