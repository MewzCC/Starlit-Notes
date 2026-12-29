// Run in the repository with Node. Read only the listed flat token blocks.
import { readFileSync, writeFileSync } from 'node:fs'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const folder = dirname(fileURLToPath(import.meta.url))
const source = resolve(folder, '../../../../blog-front/src')
const output = resolve(folder, '../references/theme-map.md')
const lines = [
  '# 星夜随笔主题变量',
  '',
  '本表提取项目 CSS 中顶格书写的基础变量块，媒体查询和组件局部例外需查看源文件。按下列选择器叠加变量，保留 var() 引用。表中只展示各作用域声明的值，最终效果以浏览器中实际继承的样式为准。',
  '',
  '从仓库根目录运行 node .agents/skills/starlit-blog-ui/scripts/theme-map.mjs --write 可更新本表。',
  '',
]

function tokens(file, selector) {
  const css = readFileSync(resolve(source, file + '.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
  const values = {}
  for (const [, key, body] of css.matchAll(/^([^\s{};][^{};]*)\{([^{}]*)\}/gm)) {
    if (key.trim() !== selector) continue
    for (const [, name, value] of body.matchAll(/(--[\w-]+)\s*:\s*([^;{}]+);/g)) {
      values[name] = value.trim().replace(/\s+/g, ' ')
    }
  }
  if (!Object.keys(values).length) throw Error('未找到变量，请核对 ' + file + ' ' + selector)
  return values
}
function table(title, ...layers) {
  const light = {},
    dark = {}
  lines.push('## ' + title, '')
  for (const [file, base, night, day] of layers) {
    if (base) {
      const values = tokens(file, base)
      Object.assign(light, values)
      Object.assign(dark, values)
    }
    if (night) Object.assign(dark, tokens(file, night))
    if (day) Object.assign(light, tokens(file, day))
    lines.push('- ' + file + '.css  ' + [base, day, night].filter(Boolean).map(code).join('、'))
  }
  lines.push('', '| 变量 | 日间 | 夜间 |', '| --- | --- | --- |')
  for (const name of new Set([...Object.keys(light), ...Object.keys(dark)])) {
    lines.push('| ' + code(name) + ' | ' + code(light[name]) + ' | ' + code(dark[name]) + ' |')
  }
  lines.push('')
}
function code(value) {
  return value ? String.fromCharCode(96) + value + String.fromCharCode(96) : '—'
}

const night = "[data-theme='dark']"
const day = "[data-theme='light']"
table('经典模式、后台与写作页', ['styles/classic', '.classic', night + ' .classic'])
table('经典内页', ['styles/notes-pages', '.classicPages', night + ' .classicPages'])
table(
  '管理后台',
  ['views/Admin/admin-page', '.adminRoot'],
  ['views/Admin/workspace', '.desk', night + ' .desk'],
)
table('文章审核', ['views/Admin/components/article-review', '.reviewDesk', night + ' .reviewDesk'])
table('写作页', ['views/Editor/article-editor', '.writer'])
table('海岛 HUD', ['views/Drive/island-hud', '.appViewport--home'])
table('海岛阅读基础', ['styles/journal', '.journal', null, day + ' .journal'])
table('海岛手帐覆盖层', [
  'views/Drive/island-book',
  '.islandBook .islandBook__binding.journal',
  ".islandBook[data-night='true'] .islandBook__binding.journal",
])
const bot = 'components/Assistant/assistant'
const paper = [bot, '.blogBot', ".blogBot[data-night='true']"]
table('纸仔', paper)
table('灯塔船长', paper, [bot, '.blogBot.captain', ".blogBot.captain[data-night='true']"])
table(
  '全局默认值，局部主题优先',
  ['styles/variables', ':root'],
  ['styles/white', null, null, day],
  ['styles/dark', null, night],
)
const content = lines.join('\n')
if (process.argv[2] === '--write') {
  writeFileSync(output, content)
  console.log('已更新主题变量表')
} else if (readFileSync(output, 'utf8').replaceAll('\r\n', '\n') !== content) {
  console.error('变量表与 CSS 不一致，请核对改动并使用 --write 更新。')
  process.exitCode = 1
} else console.log('主题变量表与 CSS 一致')
