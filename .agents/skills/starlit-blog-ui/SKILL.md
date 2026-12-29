---
name: starlit-blog-ui
description: 在 myBlog（星夜随笔 / Starlit Notes）的 blog-front 中新增、修改、修复或评审界面时使用。涵盖经典博客、海岛手帐、管理后台、文章审核、编辑器、图表、弹窗与聊天助手的日夜配色、响应式布局、动效和验收。纯后端、数据库或无关项目不触发。
---

# 星夜随笔界面规范

从仓库根目录工作。下文的前端源码路径相对于 `blog-front/src/`。先看根目录 `AGENTS.md`。用户明确指定的设计、只看样例或禁止改代码等限制优先。改动按当前任务收敛，保留已有工作。

## 开始前

1. 确认页面所在的主题作用域。用 `App.tsx` 判断渲染分支，用实际组件及同级 CSS 核对覆盖顺序。经典模式、海岛模式是展示方式。日间、夜间是另一维度。
2. 查 [日夜变量表](references/theme-map.md) 中相关作用域。按 [组件与验收规范](references/components.md) 选择现有组件、布局和测试场景。找同类页面作为基准，在现有 React、TypeScript、CSS、Ant Design 体系中实现。
3. 按需求保留功能与路由。用户只要求美化时，避免改变权限、审核逻辑、数据口径或发布流程。涉及表结构时同时执行根目录 AGENTS.md 的数据库规则。

## 主题接入

- 全局主题由 `stores/settingsStore.ts` 的 `theme` 管理，支持 light、dark、system。由 `App.tsx` 解析系统偏好，设置 `html[data-theme]` 并切换 Ant Design 算法。经典页面沿用 `components/Layout/NoteTheme.tsx`。不要再建独立的明暗状态或存储键。
- 经典前台、管理后台和编辑器在 `.classic` 内。日间使用米白底、暖白卡片、深色文字和红色重点，夜间使用炭灰底、深灰蓝卡片、浅色文字和柔和粉红重点。基准在 `styles/classic.css`，日间为默认块，夜间为 `[data-theme='dark'] .classic`。后台和编辑器从海岛进入时也走经典分支。
- 海岛场景有独立的昼夜周期。手帐看 `.islandBook[data-night]`，助手看 `.blogBot[data-night]`，跟随宿主传入的实际昼夜。保留海岛青绿和纸张层次。只对受影响的模式做调整，共用组件检查两个宿主。
- 使用语义变量。画布用 `--paper`，经典面板用 `--glass-bg`，正文与次级信息用 `--text-primary`、`--text-secondary`，边线用 `--line`，输入与代码区用 `--input-bg`、`--code-bg`。主操作用 `--accent` 配 `--paper`，重点文字用 `--accent-strong`，选中和悬停底用 `--accent-soft`。组件确需新色时，在最近的作用域声明成对的变量。避免把色值直接散写在 JSX 和多个组件中。
- 日夜适配包括浮层、菜单、提示、图表轴线、表头、遮罩、滚动区域、空态、加载、报错、禁用、键盘焦点和选中态。检查 Portal 是否离开主题容器。优先使用已有主题提供器或将浮层挂到对应容器。
- 修改共享配色或新增主题作用域时，同步维护 [变量提取脚本](scripts/theme-map.mjs) 覆盖的选择器和组件规范。执行下列命令生成并校验参考表，普通页面修改只需执行第二条。

```sh
node .agents/skills/starlit-blog-ui/scripts/theme-map.mjs --write
node .agents/skills/starlit-blog-ui/scripts/theme-map.mjs
```

## 完成条件

按组件规范验证实际页面，覆盖日夜、宽窄屏、关键交互和异常状态。区分演示数据和真实数据，说明未验证的情形。用户要效果图时提供同一场景的日夜截图，使用演示数据或隔离测试库，避免暴露真实账号、密钥和私密内容。
