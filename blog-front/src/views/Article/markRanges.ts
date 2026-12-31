import type { MarkAnchor } from '../../api/marks'
import { readingBlocks, resolveBlock } from './readingAnchor'

export type MarkIndex = ReturnType<typeof indexText>
export type Located = { index: number; range?: Range; anchor: MarkAnchor }
const excluded = 'pre,table,button,input,textarea,svg,img,video,audio,[contenteditable=true]'
// A browser can include the empty trailing bookmark button when selecting
// a whole paragraph. It contributes no text and is not a second block.
const crossesControl = (range: Range) =>
  !!range
    .cloneContents()
    .querySelector(
      'pre,table,button:not(.paragraphMark),input,textarea,svg,img,video,audio,[contenteditable=true]',
    )
const chars = (s: string) => Array.from(s)
const splitPair = (s: string, i: number) =>
  i > 0 && i < s.length && /[\uD800-\uDBFF]/.test(s[i - 1]) && /[\uDC00-\uDFFF]/.test(s[i])

export function indexText(content: HTMLElement, title: string, markdown: string) {
  const { blocks, hashes, contentVersion } = readingBlocks(content, title, markdown)
  const parts = blocks.map((block) => {
    if (block.closest(excluded)) return
    const nodes: Text[] = []
    const walker = document.createTreeWalker(block, NodeFilter.SHOW_TEXT)
    while (walker.nextNode()) {
      const node = walker.currentNode as Text
      if (node.length && !node.parentElement?.closest(excluded)) nodes.push(node)
    }
    const text = nodes.map((n) => n.data).join('')
    if (!text.trim()) return
    return { nodes, text, block }
  })
  function anchor(index: number, start = 0, end = 0): MarkAnchor {
    const { block, text } = parts[index]!
    return {
      schemaVersion: 1,
      contentVersion,
      blockIndex: index,
      blockHash: hashes[index],
      prevHash: hashes[index - 1] ?? '',
      nextHash: hashes[index + 1] ?? '',
      sourceLine: Number(block.closest<HTMLElement>('[data-source-line]')?.dataset.sourceLine ?? 0),
      offsetRatio: 0,
      start,
      end,
      exact: text.slice(start, end),
      prefix: end ? chars(text.slice(0, start)).slice(-32).join('') : '',
      suffix: end ? chars(text.slice(end)).slice(0, 32).join('') : '',
      excerpt: end ? '' : chars(text.trim()).slice(0, 100).join(''),
    }
  }
  function selection(range: Range): MarkAnchor | string | null {
    if (range.collapsed || !content.contains(range.startContainer)) return null
    const i = parts.findIndex((p) => p?.block.contains(range.startContainer))
    const part = parts[i]
    if (!part || !part.block.contains(range.endContainer) || crossesControl(range))
      return '请在同一段正文内选择文字'
    const before = range.cloneRange()
    before.selectNodeContents(part.block)
    before.setEnd(range.startContainer, range.startOffset)
    const start = before.toString().length
    const exact = range.toString(),
      end = start + exact.length
    if (!exact.trim()) return null
    if (chars(exact).length > 500) return '每次最多选择 500 个字'
    if (
      part.text.slice(start, end) !== exact ||
      splitPair(part.text, start) ||
      splitPair(part.text, end)
    )
      return '请重新选择完整文字'
    return anchor(i, start, end)
  }
  function locate(a: MarkAnchor): Located | undefined {
    let index = resolveBlock(hashes, contentVersion, a)
    if (!a.exact) return parts[index] ? { index, anchor: anchor(index) } : undefined
    let start = a.start,
      end = a.end
    if (!parts[index] || parts[index]!.text.slice(start, end) !== a.exact) {
      const matches: { index: number; start: number }[] = []
      parts.forEach((part, i) => {
        if (!part || (index >= 0 && i !== index)) return
        let at = part.text.indexOf(a.exact)
        while (at !== -1) {
          const left = part.text.slice(0, at),
            right = part.text.slice(at + a.exact.length)
          if (left.endsWith(a.prefix) && right.startsWith(a.suffix))
            matches.push({ index: i, start: at })
          at = part.text.indexOf(a.exact, at + 1)
        }
      })
      if (matches.length !== 1) return
      index = matches[0].index
      start = matches[0].start
      end = start + a.exact.length
    }
    const part = parts[index]!
    const range = new Range()
    let pos = 0
    for (const node of part.nodes) {
      const next = pos + node.length
      if (start >= pos && start < next) range.setStart(node, start - pos)
      if (end > pos && end <= next) {
        range.setEnd(node, end - pos)
        break
      }
      pos = next
    }
    if (range.toString() !== a.exact || crossesControl(range)) return
    return { index, range, anchor: anchor(index, start, end) }
  }
  return { parts, anchor, selection, locate }
}

export function overlaps(a: MarkAnchor, b: MarkAnchor) {
  return a.blockIndex === b.blockIndex && a.start < b.end && b.start < a.end
}

// Older WebViews lack CSS Highlights. Paint empty, non-interactive boxes,
// leaving the source text and inline links in their original nodes.
export function paintRanges(highlights: Map<string, Range[]>) {
  if (typeof Highlight !== 'undefined' && CSS.highlights) {
    for (const [color, ranges] of highlights)
      CSS.highlights.set('reading-' + color, new Highlight(...ranges))
    return () => {
      for (const color of highlights.keys()) CSS.highlights.delete('reading-' + color)
    }
  }
  if (!highlights.size) return
  const boxes: HTMLElement[] = []
  const clear = () => {
    for (const box of boxes.splice(0)) box.remove()
  }
  function draw() {
    clear()
    for (const [color, ranges] of highlights)
      for (const range of ranges) {
        const block = range.startContainer.parentElement?.closest<HTMLElement>('.markableBlock')
        if (!block) continue
        const bounds = block.getBoundingClientRect()
        for (const rect of range.getClientRects()) {
          const box = document.createElement('span')
          box.className = 'markFragment'
          box.setAttribute('aria-hidden', 'true')
          Object.assign(box.style, {
            top: rect.top - bounds.top + 'px',
            left: rect.left - bounds.left + 'px',
            width: rect.width + 'px',
            height: rect.height + 'px',
            backgroundColor: 'var(--mark-' + color + ')',
          })
          block.append(box)
          boxes.push(box)
        }
      }
  }
  const observer = new ResizeObserver(draw)
  for (const ranges of highlights.values())
    for (const range of ranges) {
      const block = range.startContainer.parentElement?.closest('.markableBlock')
      if (block) observer.observe(block)
    }
  return () => {
    observer.disconnect()
    clear()
  }
}
