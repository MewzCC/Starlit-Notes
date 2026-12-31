import type { Anchor, Location } from '../../api/reading'

// Content fingerprints only. The account history never stores paragraph text.
function fingerprint(text: string) {
  let value = 2166136261
  for (let i = 0; i < text.length; i++) value = Math.imul(value ^ text.charCodeAt(i), 16777619)
  return (value >>> 0).toString(16)
}
export function resolveBlock(hashes: string[], version: string, a: Anchor) {
  if (a.contentVersion === version && hashes[a.blockIndex] === a.blockHash) return a.blockIndex
  const hits = hashes.flatMap((hash, i) => (hash === a.blockHash ? [i] : []))
  if (hits.length === 1) return hits[0]
  const exact = hits.filter(
    (i) => (hashes[i - 1] ?? '') === a.prevHash && (hashes[i + 1] ?? '') === a.nextHash,
  )
  return exact.length === 1 ? exact[0] : -1
}

const clamp = (x: number) => Math.max(0, Math.min(1, x))
export function readingBlocks(content: HTMLElement, title: string, markdown: string) {
  const blocks = Array.from(
    content.querySelectorAll<HTMLElement>('h1,h2,h3,h4,h5,h6,p,pre,li,table'),
  ).filter((el) => !el.querySelector('p,li,pre,table') && !!el.textContent?.trim())
  const hashes = blocks.map((el) => fingerprint(el.textContent!.trim().replace(/\s+/g, ' ')))
  const contentVersion = fingerprint(title + '\n' + markdown)
  return { blocks, hashes, contentVersion }
}
export function readingLayout(content: HTMLElement, title: string, markdown: string) {
  const root = content.closest<HTMLElement>('.noteScroll,.islandBook__scroll')
  const viewport = root ?? document.documentElement
  const { blocks, hashes, contentVersion } = readingBlocks(content, title, markdown)
  // Use layout coordinates so modal transforms do not distort saved positions.
  const top = (node: HTMLElement) => {
    let y = 0
    for (let el: HTMLElement | null = node; el; el = el.offsetParent as HTMLElement | null)
      y += el.offsetTop
    return y
  }
  const start = () => top(content) - (root ? top(root) : 0)
  const tools = content.previousElementSibling as HTMLElement | null
  const author = content.parentElement?.querySelector<HTMLElement>(':scope > header')
  const updateHeader = () => {
    if (!tools) return
    const height =
      author && getComputedStyle(author).position === 'sticky' ? author.offsetHeight : 0
    tools.style.top = height + 2 + 'px'
  }
  updateHeader()
  const inset = () => (tools ? tools.offsetHeight + parseInt(tools.style.top) : 0)
  const checkLayout = () => {
    updateHeader()
    content.style.setProperty(
      '--reading-offset',
      Math.max(0, inset() - (root ? parseFloat(getComputedStyle(root).scrollPaddingTop) || 0 : 0)) +
        'px',
    )
  }
  function measure() {
    const y = viewport.scrollTop
    const from = start()
    const end = from + content.offsetHeight
    const bottom = y + viewport.clientHeight
    const visible = bottom > from && y + inset() < end
    const span = end - viewport.clientHeight - from + inset()
    const fraction = span > 0 ? clamp((y + inset() - from) / span) : Number(bottom >= end - 1)
    return { visible, atEnd: visible && bottom >= end - 1, fraction }
  }
  function capture(done: boolean): Location {
    const percent = done ? 100 : Math.min(99, Math.round(measure().fraction * 100))
    const y = viewport.scrollTop + inset() + (root ? top(root) : 0)
    let lo = 0,
      hi = blocks.length
    while (lo < hi) {
      const mid = (lo + hi) >>> 1
      if (top(blocks[mid]) + blocks[mid].offsetHeight <= y) lo = mid + 1
      else hi = mid
    }
    const i = Math.min(lo, blocks.length - 1)
    const b = blocks[i]
    if (!b) return { percent, anchor: null }
    return {
      percent,
      anchor: {
        schemaVersion: 1,
        contentVersion,
        blockIndex: i,
        sourceLine: Number(b.closest<HTMLElement>('[data-source-line]')?.dataset.sourceLine ?? 0),
        blockHash: hashes[i],
        prevHash: hashes[i - 1] ?? '',
        nextHash: hashes[i + 1] ?? '',
        offsetRatio: clamp((y - top(b)) / Math.max(1, b.offsetHeight)),
      },
    }
  }
  function restore(loc: Location) {
    const a = loc.anchor
    const i = a ? resolveBlock(hashes, contentVersion, a) : -1
    if (i >= 0 && a)
      viewport.scrollTop =
        top(blocks[i]) - (root ? top(root) : 0) + blocks[i].offsetHeight * a.offsetRatio - inset()
    else
      viewport.scrollTop =
        start() -
        inset() +
        (Math.max(0, content.offsetHeight - viewport.clientHeight + inset()) * loc.percent) / 100
    return i < 0
  }
  return {
    target: root ?? window,
    viewport,
    measure,
    capture,
    restore,
    updateHeader: checkLayout,
    author,
  }
}
