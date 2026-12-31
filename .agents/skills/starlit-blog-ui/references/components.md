# 组件与验收规范

以下路径相对于 `blog-front/src/`。数值来自现有组件，用于延续同类页面。具体容器与交互决定最终尺寸。

## 通用交互控件

- 交互控件使用 Ant Design。按钮使用 `Button`，表单使用 `Form` 和 `onFinish`，提交按钮指定 `htmlType="submit"`。沿用页面专属按钮样式时使用 `type="text"` 和 `rootClassName="uiAction"`，按页面作用域设置样式。保留语义化布局与正文结构。
- `main.tsx` 的 `StyleProvider` 与 `styles/index.css` 控制样式层顺序。主题和中文语言包由 `App.tsx` 的 `ConfigProvider` 提供。样式选择器应避开选择器、日期面板等组件的内部输入框和按钮。
- 继承页面配色和全屏阅读上下文的对话框复用 `components/SiteDialog.tsx`。验证子弹窗、下拉菜单、Esc 关闭顺序和退出后的焦点。全局提示复用 `components/Message/MessageProvider.tsx` 的 `message`。

## 经典前台与阅读

- `styles/classic.css` 和 `views/Home/ClassicHome.tsx` 控制导航和内容流。正文基准 16px、行高 1.55，沿用系统字体、苹方、微软雅黑回退。保留左侧导航、文章封面、清晰标题和红色交互重点。760px 及以下注意顶部栏、底部导航和安全区，检查 360px 小屏。
- `styles/notes-pages.css` 负责归档、收藏、留言和关于等经典内页。沿用 `--coast` 的日夜成对素材和 `--page-shadow`。文章缩略图有封面时用封面，缺失时沿用 `utils/noteCover.ts` 的稳定回退。图片设置明确比例、裁切和加载占位。
- 文章阅读参考 `views/Article/NoteReader.tsx` 和 `note-reader.css`。右上角并排放置全屏与关闭键。全屏覆盖整个图文弹窗，浏览器拒绝原生全屏时铺满网页。Esc 先还原弹窗，关闭键直接退出文章。保持换篇、评论和助手入口可用，保留开关动效、焦点和原列表滚动位置。不要重新引入已撤销的卡片原位缩放。Markdown 预览沿用 ReactMarkdown 与 remark-gfm，图片限宽，表格和代码块局部滚动。
- 写作参考 `views/Editor/ArticleEditorPage.tsx`、`article-editor.css`、`drafts.ts`。利用 `--writer-height` 适应软键盘。900px 及以下保留写作与预览切换、设置抽屉。测试分类、回车建标签、图库封面和草稿恢复。修改文章与新建文章的本地草稿分开，区分保存修改和发布。

## 管理后台

- 入口在 `views/Admin/AdminPage.tsx`，保持 `types/route.ts` 的 AdminTab、`utils/routing.ts`、菜单和内容分支一致。新增接口时检查 `api/` 及 `demo/adapter.ts` 的演示行为。管理权限由后端校验。
- 共用样式在 `views/Admin/admin-page.css` 和 `workspace.css`。面板用 `--admin-card-bg`，侧栏用 `--admin-sidebar-bg`，强调文字用 `--primary-color`。复用 `.desk`、`.deskHeading`、`.deskTools`、`.deskPanel`、`.deskPrimary`、`.deskEmpty`。页面规则用独立根类限定，避免通配覆盖其他菜单或 Ant Design。
- 桌面侧栏 240px，850px 及以下切为顶部菜单。主内容容器最大 1280px，使用 `container-type: inline-size`。保留 `.adminContent` 为主滚动区。标题约 25 到 34px，常规内容 14 到 16px，次要信息 12 到 13px。数字用等宽数字特性。卡片边线 1px、圆角约 18px、间距 18px，输入与主按钮高约 40 到 42px，内层圆角约 8 到 11px。
- 数据看板参考 `components/Dashboard.tsx`。数值、日期、单位、统计范围和起始日清晰可见。趋势线使用 `--chart-red`，网格用 `--line`。分类图保留青绿、金黄、蓝灰、灰紫辅助色及文字图例。支持悬浮、键盘与触控查看，处理零值、仅一个数据点、长分类名和无数据。历史未采集的日期不补造趋势。
- 列表参考 `components/PostManager.tsx`、`ImageManager.tsx`、`ArticleReviewTab.tsx`。标题列给 `minmax(0, 1fr)`，子项设 `min-width: 0`。长标题至多两行，编号置于标题下或详情内，长英文允许断行，作者可省略并在详情展示全名。优先给标题和操作留空间。按容器宽度折叠低优先级列，手机改为纵向卡片。禁止用一组固定列宽把标题压到逐字竖排。必须横向滚动的明细表只在自身容器滚动。
- 审核列表容器宽度约 920px 时合并作者与标题栏，745px 时取消独立表头，530px 时操作单独占行。时间、状态和按钮保持整行。通过用绿、待审用金、驳回用强调色、下架用中性灰，同时显示状态文字。区分下架和驳回。预览不增加阅读数，通过和驳回后同步更新列表、筛选数量与分页，失败保留原内容。
- 使用 `components/useResource.ts` 和 `WorkspaceUI.tsx` 中的加载、错误重试与对话框。关闭键在右上角，支持 Esc、取消和焦点返回。长文只滚动正文，保留操作区。删除、驳回等高影响操作确认对象与后果，请求中防重复提交。切换日夜不应重置未保存输入、筛选与分页。
- AI 配置、分类和标签页面分别沿用 `ai-settings.css`、`category-tab.css`。区分已保存与未保存，密钥不回显，两个助手的设定独立。

## 海岛与助手

- 场景叠层看 `views/Drive/island-hud.css` 的 `--drift-*`。手帐先继承 `styles/journal.css`，再由 `views/Drive/island-book.css` 的 `.islandBook__binding.journal` 覆盖。日间米色纸张与深青色书脊，夜间深青纸张与薄荷色重点。注意 815px 窄屏和 525px 以下低高度场景。保留翻页、返回与场景输入隔离。
- `components/Assistant/assistant.css` 中纸仔用暖纸色，灯塔船长用海蓝色。沿用 `--bot-*` 和 `--bot-coast`，检查悬浮、聊天、流式输出、收起、软键盘与安全区。避免遮挡文章退出、导航、表单和岛屿控制。后台、写作页、登录页和 404 保持现有助手隐藏逻辑。

## 动效与验收

- 小控件反馈约 140 到 240ms，页面入场约 300 到 460ms。优先使用 opacity 与 transform，减少布局抖动。经典切换明暗沿用 NoteTheme 的 View Transition 和降级逻辑。响应 `prefers-reduced-motion: reduce`，关闭非必要位移、扫光和入场动效后，功能与最终状态保持可用。
- 在 `blog-front` 运行 `npm run demo -- --host 127.0.0.1 --port 4173` 或复用已启动的演示服务。经典后台示例路径为 `/?presentation=classic&page=admin&tab=review`。演示页只用于交互检查。涉及持久化时另用隔离测试环境验证。
- 用同一数据检查日间、夜间及切换中的页面。至少覆盖桌面、侧栏挤压的中等宽度、手机。审核回归优先测 1320、1115、851、850、390 和 320px。观察页面横向溢出、按钮可点击区域、两行长标题、长作者名、完整时间、三按钮同时出现和超长编号。检查 Tab、焦点环、关闭按钮、Esc、触屏和减少动态效果。
- 验证空列表、搜索无结果、加载失败、重试、重复点击、末页项目移除、弹窗内确认与取消。使用测试数据，避免更改真实文章状态。
- 在 `blog-front` 对修改文件执行 `npx eslint` 与 `npx prettier --check` 的适用检查，运行 `npm test` 和 `npm run build`。按影响范围补充浏览器或后端测试。最终说明实际验证结果和未覆盖项。
