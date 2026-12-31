import { it, expect } from 'vitest'
import { indexText, overlaps } from './markRanges'
function build(html: string) {
  const content = document.createElement('div')
  content.innerHTML = html
  return indexText(content, 'title', html)
}
it('anchors inline text in UTF-16 without changing the link, spaces or emoji', () => {
  const html = '<p>甲🌱 <strong>文字</strong>  <a href="/">链接</a>。</p>'
  const before = build(html)
  const range = new Range()
  const p = before.parts[0]!.block
  range.setStart(p.firstChild!, 1)
  range.setEnd(p.querySelector('a')!.firstChild!, 1)
  const a = before.selection(range)
  if (!a || typeof a === 'string') throw Error('missing selection')
  expect(a.exact).toBe('🌱 文字  链')
  expect(a.end - a.start).toBe(a.exact.length)
  expect(before.locate(a)?.range?.toString()).toBe(a.exact)
  const changed = build('<p>新增段落</p>' + html.replace('甲', '前言甲'))
  expect(changed.locate(a)?.index).toBe(1)
  expect(changed.locate(a)?.range?.toString()).toBe(a.exact)
  expect(p.querySelector('a')?.getAttribute('href')).toBe('/')
  range.setStart(p.firstChild!, 2)
  expect(typeof before.selection(range)).toBe('string')
  expect(overlaps(a, { ...a, start: a.end, end: a.end + 1 })).toBe(false)
  expect(overlaps(a, { ...a, start: a.end - 1 })).toBe(true)
})
it('leaves ambiguous anchors unresolved when text repeats after an edit', () => {
  const before = build('<p>甲</p><p>重复</p><p>乙</p>')
  const next = build('<p>新的开头</p><p>甲</p><p>重复</p><p>乙</p><p>甲</p><p>重复</p><p>乙</p>')
  expect(next.locate(before.anchor(1))).toBeUndefined()
  expect(next.locate(before.anchor(1, 0, 2))).toBeUndefined()
  expect(before.locate(before.anchor(1))?.index).toBe(1)
})
it('excludes tables, code blocks, images, long or multi-paragraph ranges', () => {
  const index = build(
    '<pre>code</pre><table><tr><td>row</td></tr></table><p>甲<img/>乙</p><p>' +
      '风'.repeat(501) +
      '</p>',
  )
  expect(index.parts.filter(Boolean)).toHaveLength(2)
  const range = new Range()
  const first = index.parts[2]!.block,
    last = index.parts[3]!.block
  range.selectNodeContents(first)
  expect(typeof index.selection(range)).toBe('string')
  range.setEnd(last.firstChild!, 1)
  expect(typeof index.selection(range)).toBe('string')
  range.selectNodeContents(last)
  expect(typeof index.selection(range)).toBe('string')
})
it('allows a complete paragraph even when the browser includes the bookmark button', () => {
  const index = build('<p>一整段文字<button class="paragraphMark"></button></p>')
  const range = new Range()
  range.selectNodeContents(index.parts[0]!.block)
  expect(index.selection(range)).toMatchObject({ exact: '一整段文字', start: 0, end: 5 })
})
