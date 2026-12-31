import { Button } from 'antd'
import { createPortal } from 'react-dom'
import { useEffect, useMemo, useRef, useState, type RefObject } from 'react'
import { BookOutlined, HighlightOutlined } from '@ant-design/icons'
import { colors, marksAPI, type Mark, type MarkAnchor, type Kind } from '../../api/marks'
import { useReadingStore } from '../../stores/readingStore'
import { MarkCards, MarkDialog, MarkEditor, type EditMark } from '../Marks/MarkPanel'
import { useMarks } from '../Marks/useMarks'
import { indexText, paintRanges, overlaps, type Located, type MarkIndex } from './markRanges'

type Props = {
  onJump: () => void
  body: RefObject<HTMLElement>
  article: { id: string; title: string; content: string }
}
function jump(index: MarkIndex, target?: Located) {
  const block = target ? index.parts[target.index]?.block : index.parts.find(Boolean)?.block
  if (!block) return
  const root =
    block.closest<HTMLElement>('.noteScroll,.islandBook__scroll') ?? document.documentElement
  const align = () => {
    const rect = target?.range?.getBoundingClientRect() ?? block.getBoundingClientRect()
    const y = root === document.documentElement ? 0 : root.getBoundingClientRect().top
    root.scrollTop += rect.top + Math.min(rect.height, 80) / 2 - y - root.clientHeight / 2
  }
  const observer = new ResizeObserver(align)
  const events = new AbortController()
  function stop() {
    events.abort()
    observer.disconnect()
    window.clearTimeout(timer)
  }
  const timer = window.setTimeout(stop, 3000)
  observer.observe(block.closest('.articleContent')!)
  for (const name of ['wheel', 'touchstart', 'pointerdown', 'keydown'])
    window.addEventListener(name, stop, { capture: true, passive: true, signal: events.signal })
  align()
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches)
    block.animate(
      [
        { backgroundColor: getComputedStyle(block).getPropertyValue('--accent-soft') },
        { backgroundColor: 'transparent' },
      ],
      { duration: 1600 },
    )
  return stop
}
export default function ReaderMarks({ article: { id, title, content }, body, onJump }: Props) {
  const [index, setIndex] = useState<MarkIndex>()
  const { items, busy, failed, refresh } = useMarks({ articleId: id }, Infinity)
  const [panel, show] = useState<number | 'list'>()
  const [editing, edit] = useState<EditMark>()
  const [selection, select] = useState<MarkAnchor | string | null>(null)
  const [error, setError] = useState('')
  const [relink, attach] = useState<Mark>()
  const [saving, setSaving] = useState(false)
  const cancelJump = useRef<() => void>()
  useEffect(() => () => cancelJump.current?.(), [])
  const pending = useRef(useReadingStore.getState().markTarget)
  const [offer, setOffer] = useState<string>()
  const interacted = useRef(false)
  useEffect(() => {
    if (pending.current?.articleId !== id) return
    const events = new AbortController()
    const stop = () => {
      interacted.current = true
      events.abort()
    }
    for (const name of ['wheel', 'touchstart', 'pointerdown', 'keydown'])
      window.addEventListener(name, stop, { capture: true, passive: true, signal: events.signal })
    return () => events.abort()
  }, [id])
  const positions = useMemo(() => {
    const map = new Map<string, Located>()
    if (index)
      for (const mark of items) {
        if (!mark.anchor) continue
        const target = index.locate(mark.anchor)
        if (target) map.set(mark.id, target)
      }
    return map
  }, [items, index])
  useEffect(() => {
    if (!body.current) return
    const current = indexText(body.current, title, content)
    setIndex(current)
    current.parts.forEach((p) => p?.block.classList.add('markableBlock'))
    const onSelect = () => {
      const active = document.getSelection()
      select(active?.rangeCount ? current.selection(active.getRangeAt(0)) : null)
    }
    document.addEventListener('selectionchange', onSelect)
    const source = body.current
    return () => {
      document.removeEventListener('selectionchange', onSelect)
      if (source.contains(document.getSelection()?.anchorNode ?? null))
        document.getSelection()?.removeAllRanges()
      current.parts.forEach((p) => p?.block.classList.remove('markableBlock'))
    }
  }, [body, title, content, id])
  const bookmarks = useMemo(() => {
    const marked = new Set<number>()
    for (const m of items) {
      const pos = positions.get(m.id)
      if (m.kind === 'bookmark' && pos) marked.add(pos.index)
    }
    return marked
  }, [items, positions])
  useEffect(() => {
    if (!index) return
    const highlights = new Map<string, Range[]>()
    for (const m of items) {
      const pos = positions.get(m.id)
      if (!pos) continue
      if (m.kind === 'highlight' && pos.range && m.color in colors) {
        const ranges = highlights.get(m.color) ?? []
        ranges.push(pos.range)
        highlights.set(m.color, ranges)
      }
    }
    return paintRanges(highlights)
  }, [index, positions, items])
  function go(m: Mark) {
    if (!index) return
    setOffer(undefined)
    const pos = positions.get(m.id)
    if (m.anchor && !pos) {
      show('list')
      setError('原文已变更，请重新关联')
      return
    }
    show(undefined)
    onJump()
    cancelJump.current?.()
    const frame = requestAnimationFrame(() => {
      cancelJump.current = jump(index, pos)
    })
    cancelJump.current = () => cancelAnimationFrame(frame)
  }
  useEffect(() => {
    const target = pending.current
    if (!index || target?.articleId !== id || busy || failed) return
    pending.current = undefined
    useReadingStore.setState({ markTarget: undefined })
    const m = items.find((item) => item.id === target.id)
    if (!m) {
      setError('标注已不存在')
      return
    }
    if (interacted.current) {
      setOffer(m.id)
      return
    }
    const pos = positions.get(m.id)
    if (m.anchor && !pos) {
      show('list')
      setError('原文已变更，请重新关联')
      return
    }
    onJump()
    cancelJump.current = jump(index, pos)
  }, [busy, failed, index, items, id, positions, onJump])
  const quote = typeof selection === 'object' ? selection : null
  const paragraph = typeof panel === 'number' ? index?.anchor(panel) : undefined
  const bookmark = items.find((m) => m.kind === 'bookmark' && positions.get(m.id)?.index === panel)
  function begin(kind: Kind, anchor: MarkAnchor | null, existing?: Mark) {
    setError('')
    if (kind === 'highlight' && anchor) {
      const overlap = items.find((item) => {
        const pos = positions.get(item.id)
        return (
          item.id !== existing?.id &&
          item.kind === 'highlight' &&
          pos &&
          overlaps(anchor, pos.anchor)
        )
      })
      if (overlap) {
        const previous = positions.get(overlap.id)!.anchor
        if (existing || previous.start !== anchor.start || previous.end !== anchor.end) {
          setError('与已有高亮重叠，请重新选择')
          return
        }
        edit({ draft: overlap })
        return
      }
    }
    edit(
      existing
        ? { draft: { ...existing, anchor }, relink: true }
        : {
            draft: {
              id: crypto.randomUUID(),
              revision: 0,
              kind,
              articleId: id,
              color: kind === 'highlight' ? 'gold' : '',
              noteText: '',
              anchor,
            },
          },
    )
  }
  async function toggleBookmark() {
    if (!paragraph || saving) return
    setSaving(true)
    try {
      if (bookmark) await marksAPI.remove(bookmark)
      else
        await marksAPI.save({
          id: crypto.randomUUID(),
          revision: 0,
          kind: 'bookmark',
          articleId: id,
          color: '',
          anchor: paragraph,
          noteText: '',
        })
      show(undefined)
      refresh()
    } catch {
      setError('书签未能保存，请刷新后重试')
      refresh()
    } finally {
      setSaving(false)
    }
  }
  const stale = (m: Mark) => !!m.anchor && !positions.has(m.id)
  const disabled = busy || failed || !index
  const entries = items.filter((m) => panel === 'list' || positions.get(m.id)?.index === panel)
  const linkingText = relink?.kind === 'highlight' || !!relink?.anchor?.exact

  return (
    <>
      {index?.parts.map(
        (p, i) =>
          p &&
          createPortal(
            <Button
              type="text"
              rootClassName="uiAction"
              className="paragraphMark"
              aria-label={'第 ' + (i + 1) + ' 段的书签与笔记'}
              aria-pressed={bookmarks.has(i)}
              title={bookmarks.has(i) ? '已加书签 · 管理段落' : '段落书签与笔记'}
              onClick={() => {
                setError('')
                show(i)
              }}
            />,
            p.block,
            String(i),
          ),
      )}
      <Button
        type="text"
        rootClassName="uiAction"
        onClick={() => {
          setError('')
          show('list')
        }}
      >
        <BookOutlined />
        书签与笔记{items.length ? ' · ' + items.length : ''}
      </Button>
      {failed && (
        <Button type="text" rootClassName="uiAction" onClick={refresh}>
          标注加载失败 · 重试
        </Button>
      )}
      {offer && (
        <Button
          type="text"
          rootClassName="uiAction"
          onClick={() => {
            const m = items.find((item) => item.id === offer)
            if (m) go(m)
            else {
              setOffer(undefined)
              setError('标注已不存在')
            }
          }}
        >
          前往所选标注
        </Button>
      )}
      {typeof selection === 'string' ? (
        <span role="status">{selection}</span>
      ) : (
        quote &&
        !relink && (
          <>
            <Button
              type="text"
              rootClassName="uiAction"
              disabled={disabled}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => begin('highlight', quote)}
            >
              <HighlightOutlined />
              高亮
            </Button>
            <Button
              type="text"
              rootClassName="uiAction"
              disabled={disabled}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => begin('note', quote)}
            >
              选句笔记
            </Button>
          </>
        )
      )}
      {relink && (
        <>
          {linkingText && quote ? (
            <Button
              type="text"
              rootClassName="uiAction"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => begin(relink.kind, quote, relink)}
            >
              关联选句
            </Button>
          ) : (
            <span>{linkingText ? '重新选择一句文字' : '点击目标段落旁的书签'}</span>
          )}
          <Button type="text" rootClassName="uiAction" onClick={() => attach(undefined)}>
            取消关联
          </Button>
        </>
      )}
      {error && panel === undefined && (
        <Button type="text" rootClassName="uiAction" role="alert" onClick={() => setError('')}>
          {error} ×
        </Button>
      )}
      {panel !== undefined && (
        <MarkDialog
          title={paragraph ? '段落书签与笔记' : '本篇标注'}
          close={() => show(undefined)}
          busy={saving}
        >
          {paragraph && <div className="markQuote">{paragraph.excerpt}</div>}
          <div className="markActions">
            {paragraph && relink && !linkingText ? (
              <Button
                type="text"
                rootClassName="uiAction"
                disabled={disabled}
                className="markPrimary"
                onClick={() => begin(relink.kind, paragraph, relink)}
              >
                关联到此段
              </Button>
            ) : (
              <>
                {paragraph && (
                  <Button
                    type="text"
                    rootClassName="uiAction"
                    disabled={disabled || saving}
                    onClick={toggleBookmark}
                  >
                    {bookmark ? '取消书签' : '添加书签'}
                  </Button>
                )}
                <Button
                  type="text"
                  rootClassName="uiAction"
                  disabled={disabled || saving}
                  className="markPrimary"
                  onClick={() => begin('note', paragraph ?? null)}
                >
                  {paragraph ? '写段落笔记' : '写整篇笔记'}
                </Button>
              </>
            )}
          </div>
          {error && <p role="alert">{error}</p>}
          {failed ? (
            <Button type="text" rootClassName="uiAction" onClick={refresh}>
              标注加载失败 · 重试
            </Button>
          ) : busy ? (
            <p role="status">正在读取标注…</p>
          ) : (
            !entries.length && <p>点击段落旁的书签图标，或选中文字添加高亮和笔记。</p>
          )}
          <MarkCards
            items={entries}
            stale={stale}
            open={go}
            edit={edit}
            relink={(m) => {
              setError('')
              show(undefined)
              attach(m)
            }}
          />
        </MarkDialog>
      )}
      {editing && (
        <MarkEditor
          edit={editing}
          close={() => edit(undefined)}
          done={() => {
            edit(undefined)
            attach(undefined)
            setError('')
            document.getSelection()?.removeAllRanges()
            refresh()
          }}
        />
      )}
    </>
  )
}
