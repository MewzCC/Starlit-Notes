# 星夜随笔主题变量

本表提取项目 CSS 中顶格书写的基础变量块，媒体查询和组件局部例外需查看源文件。按下列选择器叠加变量，保留 var() 引用。表中只展示各作用域声明的值，最终效果以浏览器中实际继承的样式为准。

从仓库根目录运行 node .agents/skills/starlit-blog-ui/scripts/theme-map.mjs --write 可更新本表。

## 经典模式、后台与写作页

- styles/classic.css  `.classic`、`[data-theme='dark'] .classic`

| 变量 | 日间 | 夜间 |
| --- | --- | --- |
| `--rail` | `clamp(170px, 15.2vw, 250px)` | `clamp(170px, 15.2vw, 250px)` |
| `--top` | `76px` | `76px` |
| `--paper` | `#fdfbf7` | `#181921` |
| `--bg-primary` | `var(--paper)` | `var(--paper)` |
| `--glass-bg` | `#fffefa` | `#22242f` |
| `--text-primary` | `#252421` | `#f7f6f3` |
| `--text-secondary` | `#66625e` | `#babccf` |
| `--input-bg` | `#f1eee9` | `#292b37` |
| `--border-color` | `#25221d1c` | `#ffffff20` |
| `--shadow-color` | `#31231c0c` | `#0001` |
| `--accent` | `#dc193d` | `#ff6680` |
| `--accent-strong` | `#b51433` | `#ff91a4` |
| `--accent-soft` | `#ed234513` | `#ff36561f` |
| `--purple` | `var(--accent)` | `var(--accent)` |
| `--bg-station` | `var(--glass-bg)` | `var(--glass-bg)` |
| `--line` | `var(--border-color)` | `var(--border-color)` |
| `--code-bg` | `var(--input-bg)` | `var(--input-bg)` |
| `--action-bg` | `var(--input-bg)` | `var(--input-bg)` |
| `--action-text` | `var(--text-primary)` | `var(--text-primary)` |

## 经典内页

- styles/notes-pages.css  `.classicPages`、`[data-theme='dark'] .classicPages`

| 变量 | 日间 | 夜间 |
| --- | --- | --- |
| `--coast` | `url('/notes/coast-day.webp')` | `url('/notes/coast-night.webp')` |
| `--page-shadow` | `0 16px 45px -20px #37281833, 0 2px 6px #37281808` | `0 16px 44px -18px #02040d88` |

## 管理后台

- views/Admin/admin-page.css  `.adminRoot`
- views/Admin/workspace.css  `.desk`、`[data-theme='dark'] .desk`

| 变量 | 日间 | 夜间 |
| --- | --- | --- |
| `--admin-bg` | `var(--paper)` | `var(--paper)` |
| `--admin-sidebar-bg` | `var(--glass-bg)` | `var(--glass-bg)` |
| `--admin-card-bg` | `var(--glass-bg)` | `var(--glass-bg)` |
| `--admin-card-hover` | `var(--input-bg)` | `var(--input-bg)` |
| `--primary-color` | `var(--accent-strong)` | `var(--accent-strong)` |
| `--glass-border` | `1px solid var(--line)` | `1px solid var(--line)` |
| `--glass-shadow` | `0 4px 30px var(--shadow-color)` | `0 4px 30px var(--shadow-color)` |
| `--chart-red` | `#df4258` | `#ff8295` |
| `--gap` | `18px` | `18px` |
| `--pad` | `clamp(18px, 1.7vw, 28px)` | `clamp(18px, 1.7vw, 28px)` |

## 文章审核

- views/Admin/components/article-review.css  `.reviewDesk`、`[data-theme='dark'] .reviewDesk`

| 变量 | 日间 | 夜间 |
| --- | --- | --- |
| `--review-green` | `#21785b` | `#89dcb9` |
| `--review-gold` | `#9b6506` | `#f4c473` |

## 写作页

- views/Editor/article-editor.css  `.writer`

| 变量 | 日间 | 夜间 |
| --- | --- | --- |
| `--write-muted` | `color-mix(in srgb, var(--text-secondary) 78%, var(--paper))` | `color-mix(in srgb, var(--text-secondary) 78%, var(--paper))` |

## 海岛 HUD

- views/Drive/island-hud.css  `.appViewport--home`

| 变量 | 日间 | 夜间 |
| --- | --- | --- |
| `--drift-paper` | `#f7fbff` | `#f7fbff` |
| `--drift-ink` | `#10243b` | `#10243b` |
| `--drift-muted` | `#486079` | `#486079` |
| `--drift-accent` | `#86f7da` | `#86f7da` |
| `--drift-line` | `#14335626` | `#14335626` |
| `--gutter` | `clamp(22px, 4.5vw, 104px)` | `clamp(22px, 4.5vw, 104px)` |
| `--floor` | `calc(clamp(24px, 5dvh, 72px) + env(safe-area-inset-bottom))` | `calc(clamp(24px, 5dvh, 72px) + env(safe-area-inset-bottom))` |
| `--nav-height` | `clamp(76px, 10dvh, 108px)` | `clamp(76px, 10dvh, 108px)` |
| `--text-primary` | `#f5fbff` | `#f5fbff` |
| `--text-secondary` | `#c4d6e7` | `#c4d6e7` |
| `--bg-primary` | `#081b30` | `#081b30` |
| `--border-color` | `#c2deff3b` | `#c2deff3b` |
| `--input-bg` | `#a0cfff0d` | `#a0cfff0d` |
| `--accent` | `var(--drift-accent)` | `var(--drift-accent)` |
| `--accent-soft` | `#86f7da30` | `#86f7da30` |

## 海岛阅读基础

- styles/journal.css  `.journal`、`[data-theme='light'] .journal`

| 变量 | 日间 | 夜间 |
| --- | --- | --- |
| `--text-primary` | `#0b2f41` | `#f0f8ff` |
| `--text-secondary` | `#436174` | `#afc5db` |
| `--accent` | `#007467` | `#89f5db` |
| `--accent-soft` | `#02857912` | `#87f5dd17` |
| `--accent-strong` | `#056254` | `#9dfbe4` |
| `--bg-primary` | `#f7fcfd` | `#07162b` |
| `--bg-station` | `#fff` | `#0d233b` |
| `--line` | `#204c6026` | `#a7d3ff2b` |
| `--border-color` | `var(--line)` | `var(--line)` |
| `--input-bg` | `#12698d0a` | `#b7ddff0c` |
| `--code-bg` | `#e4f2f3` | `#0e2541` |
| `--wash` | `#83eae845` | `#0f6e8738` |
| `--paper` | `#f7fcfd` | `#07162b` |
| `--glow` | `#7eddda40` | `#0f456e50` |

## 海岛手帐覆盖层

- views/Drive/island-book.css  `.islandBook .islandBook__binding.journal`、`.islandBook[data-night='true'] .islandBook__binding.journal`

| 变量 | 日间 | 夜间 |
| --- | --- | --- |
| `--book-gutter` | `clamp(25px, 3.3vw, 60px)` | `clamp(25px, 3.3vw, 60px)` |
| `--spine` | `36%` | `36%` |
| `--text-primary` | `#1b3938` | `#fff6df` |
| `--text-secondary` | `#526761` | `#b4c8bf` |
| `--accent` | `#116d61` | `#8ae2c9` |
| `--accent-strong` | `#00574a` | `#aafbe2` |
| `--accent-soft` | `#17655613` | `#79e9cd1c` |
| `--ink-stamp` | `#b95332` | `#ffad81` |
| `--bg-primary` | `#fffaf0` | `#112b2f` |
| `--paper` | `#fffbf2` | `#162e32` |
| `--sheet` | `#ebf1e4` | `#143c40` |
| `--grid` | `#215c5310` | `#acf7e70b` |
| `--line` | `#255e502e` | `#ceebdc30` |
| `--input-bg` | `#336c5310` | `#83d9c70d` |
| `--code-bg` | `#edeee4` | `#244950` |
| `--bg-station` | `#f3f0e5` | `#1e4045` |
| `--binding` | `#16615f` | `#0a3035` |
| `--edge` | `#cfbe9d` | `#496466` |
| `--paper-edge` | `#efe6d4` | `#35474d` |
| `--grain` | `radial-gradient(#5742270a 0.64px, transparent 0.9px) 0 0 / 3px 4px` | `radial-gradient(#edc88208 0.64px, transparent 0.95px) 0 0 / 4px 3px` |

## 纸仔

- components/Assistant/assistant.css  `.blogBot`、`.blogBot[data-night='true']`

| 变量 | 日间 | 夜间 |
| --- | --- | --- |
| `--bot-bg` | `#fffdf2` | `#2b2b28` |
| `--bot-ink` | `#322d25` | `#fff8e8` |
| `--bot-muted` | `#736758` | `#d2c7b3` |
| `--bot-soft` | `#f8f1df` | `#3b3a35` |
| `--bot-primary` | `#c83c32` | `#c83c32` |
| `--bot-line` | `#392e241c` | `#fff2d518` |
| `--bot-tint` | `#ffe7df` | `#553132` |
| `--bot-edge` | `#322d25` | `#c47760` |
| `--bot-shadow` | `#30201a24` | `#0004` |
| `--bot-bottom` | `max(22px, env(safe-area-inset-bottom))` | `max(22px, env(safe-area-inset-bottom))` |

## 灯塔船长

- components/Assistant/assistant.css  `.blogBot`、`.blogBot[data-night='true']`
- components/Assistant/assistant.css  `.blogBot.captain`、`.blogBot.captain[data-night='true']`

| 变量 | 日间 | 夜间 |
| --- | --- | --- |
| `--bot-bg` | `#fffef7` | `#172c3a` |
| `--bot-ink` | `#143346` | `#f3f8ff` |
| `--bot-muted` | `#496675` | `#b4cdda` |
| `--bot-soft` | `#edf5f5` | `#203b4b` |
| `--bot-primary` | `#db492f` | `#db492f` |
| `--bot-line` | `#392e241c` | `#fff2d518` |
| `--bot-tint` | `#20596d` | `#306577` |
| `--bot-edge` | `#322d25` | `#c47760` |
| `--bot-shadow` | `#30201a24` | `#0004` |
| `--bot-bottom` | `max(22px, env(safe-area-inset-bottom))` | `max(22px, env(safe-area-inset-bottom))` |
| `--bot-veil` | `#eaf8ff` | `#102b4e` |
| `--bot-coast` | `url('/notes/coast-day.webp')` | `url('/notes/coast-night.webp')` |

## 全局默认值，局部主题优先

- styles/variables.css  `:root`
- styles/white.css  `[data-theme='light']`
- styles/dark.css  `[data-theme='dark']`

| 变量 | 日间 | 夜间 |
| --- | --- | --- |
| `--font-family` | `'Manrope', 'Segoe UI', sans-serif` | `'Manrope', 'Segoe UI', sans-serif` |
| `--font-weight-normal` | `500` | `500` |
| `--font-weight-bold` | `700` | `700` |
| `--font-weight-black` | `900` | `900` |
| `--line-height` | `1.6` | `1.6` |
| `--border-radius-sm` | `12px` | `12px` |
| `--border-radius-md` | `16px` | `16px` |
| `--border-radius-lg` | `24px` | `24px` |
| `--border-radius-full` | `999px` | `999px` |
| `--spacing-xs` | `4px` | `4px` |
| `--spacing-sm` | `8px` | `8px` |
| `--spacing-md` | `12px` | `12px` |
| `--spacing-lg` | `16px` | `16px` |
| `--spacing-xl` | `20px` | `20px` |
| `--spacing-2xl` | `24px` | `24px` |
| `--transition-fast` | `140ms ease` | `140ms ease` |
| `--transition-normal` | `160ms ease` | `160ms ease` |
| `--transition-slow` | `240ms ease` | `240ms ease` |
| `--shadow-sm` | `0 4px 12px var(--shadow-color)` | `0 4px 12px var(--shadow-color)` |
| `--shadow-md` | `0 8px 24px var(--shadow-color)` | `0 8px 24px var(--shadow-color)` |
| `--shadow-lg` | `0 16px 48px var(--shadow-color)` | `0 16px 48px var(--shadow-color)` |
| `--shadow-xl` | `0 24px 90px var(--shadow-color)` | `0 24px 90px var(--shadow-color)` |
| `--code-text` | `#ff90c0` | `#ff90c0` |
| `--danger` | `#ff4d4f` | `#ff4d4f` |
| `--warning` | `#faad14` | `#faad14` |
| `--success` | `#52c41a` | `#52c41a` |
| `--purple` | `#7c5cff` | `#7c5cff` |
| `--purple-soft` | `rgba(124, 92, 255, 0.18)` | `rgba(124, 92, 255, 0.18)` |
| `--bg-primary` | `#f3fafc` | `#071427` |
| `--bg-gradient` | `radial-gradient(1000px 520px at -8% -8%, rgba(99, 196, 255, 0.24), transparent 64%), radial-gradient(860px 480px at 108% 8%, rgba(124, 240, 198, 0.24), transparent 64%), radial-gradient(840px 500px at 52% 108%, rgba(136, 145, 255, 0.18), transparent 64%), linear-gradient(165deg, #f6feff 0%, #ecf9fc 54%, #e3f2f9 100%)` | `radial-gradient(1100px 620px at -8% -10%, rgba(104, 211, 255, 0.2), transparent 65%), radial-gradient(900px 560px at 108% 6%, rgba(135, 246, 197, 0.16), transparent 64%), radial-gradient(900px 620px at 56% 108%, rgba(112, 126, 255, 0.15), transparent 66%), linear-gradient(165deg, #061225 0%, #0a1d33 48%, #122744 100%)` |
| `--text-primary` | `rgba(16, 39, 63, 0.94)` | `rgba(242, 248, 255, 0.96)` |
| `--text-secondary` | `rgba(44, 82, 112, 0.76)` | `rgba(207, 222, 239, 0.72)` |
| `--border-color` | `rgba(58, 125, 173, 0.2)` | `rgba(164, 205, 255, 0.2)` |
| `--glass-bg` | `rgba(255, 255, 255, 0.68)` | `rgba(10, 30, 52, 0.58)` |
| `--glass-border` | `rgba(203, 230, 249, 0.86)` | `rgba(176, 219, 255, 0.16)` |
| `--shadow-color` | `rgba(43, 88, 128, 0.14)` | `rgba(5, 18, 35, 0.44)` |
| `--input-bg` | `rgba(232, 246, 255, 0.8)` | `rgba(8, 24, 41, 0.52)` |
| `--code-bg` | `rgba(226, 241, 251, 0.92)` | `rgba(5, 20, 36, 0.62)` |
| `--quote-border` | `rgba(70, 146, 199, 0.64)` | `rgba(106, 186, 255, 0.72)` |
| `--accent` | `#1ca7d9` | `#61d6ff` |
| `--accent-strong` | `#4f75ff` | `#73a8ff` |
| `--accent-soft` | `rgba(28, 167, 217, 0.15)` | `rgba(97, 214, 255, 0.18)` |
| `--action-bg` | `rgba(0, 0, 0, 0.06)` | `rgba(255, 255, 255, 0.1)` |
| `--action-border` | `rgba(0, 0, 0, 0.1)` | `rgba(255, 255, 255, 0.2)` |
| `--action-text` | `rgba(16, 39, 63, 0.8)` | `rgba(255, 255, 255, 0.8)` |
