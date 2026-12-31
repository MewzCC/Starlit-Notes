import { useState, useRef, useEffect, useLayoutEffect, type ReactNode } from 'react'
import { CloseOutlined, BookOutlined, HighlightOutlined, EditOutlined } from '@ant-design/icons'
import { colors, kinds, marksAPI, type Mark, type MarkDraft, type Color } from '../../api/marks'
import { demoReading } from '../../api/reading'
import './marks.css'

export function MarkDialog({
  title,
  close,
  children,
  busy = false,
}: {
  title: string
  close: () => void
  children: ReactNode
  busy?: boolean
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  useLayoutEffect(() => {
    const el = dialog.current!
    el.showModal()
    const viewport = window.visualViewport
    const resize = () => {
      if (!viewport || viewport.scale !== 1) return
      el.style.setProperty('--mark-height', viewport.height + 'px')
      el.style.setProperty(
        '--mark-keyboard',
        Math.max(0, innerHeight - viewport.height - viewport.offsetTop) + 'px',
      )
    }
    resize()
    viewport?.addEventListener('resize', resize)
    viewport?.addEventListener('scroll', resize)
    el.querySelector('textarea')?.focus()
    return () => {
      viewport?.removeEventListener('resize', resize)
      viewport?.removeEventListener('scroll', resize)
      el.close()
    }
  }, [])
  useEffect(() => {
    // A disabled save button can leave focus on the body. Only the top editor
    // handles Escape, before the article modal's document listener.
    function escape(event: KeyboardEvent) {
      if (event.key !== 'Escape' || event.isComposing) return
      const stack = document.querySelectorAll('.markDialog[open]')
      if (stack[stack.length - 1] !== dialog.current) return
      event.preventDefault()
      event.stopImmediatePropagation()
      if (!busy) close()
    }
    window.addEventListener('keydown', escape, true)
    return () => window.removeEventListener('keydown', escape, true)
  }, [busy, close])
  return (
    <dialog
      ref={dialog}
      className="markDialog"
      aria-label={title}
      aria-busy={busy}
      onKeyDown={(e) => e.stopPropagation()}
      onCancel={(e) => {
        e.preventDefault()
        if (!busy) close()
      }}
    >
      <div className="markHead">
        <strong>{title}</strong>
        <button type="button" aria-label="关闭标注窗口" disabled={busy} onClick={close}>
          <CloseOutlined />
        </button>
      </div>
      {demoReading && <small>演示数据仅在本页生效</small>}
      {children}
    </dialog>
  )
}
export type EditMark = { draft: MarkDraft; remove?: Mark; relink?: boolean }
export function MarkEditor({
  edit,
  close,
  done,
}: {
  edit: EditMark
  close: () => void
  done: () => void
}) {
  const { draft, remove, relink } = edit
  const [value, setValue] = useState(draft)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [remote, setRemote] = useState<Mark>()
  const [discard, setDiscard] = useState(false)
  const note = draft.kind === 'note'
  const dirty = !remove && value.noteText !== draft.noteText
  const length = Array.from(value.noteText).length
  const title =
    (remove ? '删除' : relink ? '重新关联' : value.revision ? '编辑' : '添加') + kinds[value.kind]
  useEffect(() => {
    if (!dirty) return
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault()
      event.returnValue = true
    }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])
  function cancel() {
    if (discard) setDiscard(false)
    else if (dirty) setDiscard(true)
    else close()
  }
  async function save() {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      if (remove) await marksAPI.remove(remove)
      else await marksAPI.save(value)
      done()
    } catch (e) {
      const status = (e as { status?: number }).status
      if (status === 409) {
        setError(
          value.kind === 'highlight'
            ? '高亮已变更或选区重叠，请刷新后重选'
            : '标注已变更，请刷新后重试',
        )
        if (note && !remove && value.revision) {
          const latest = await marksAPI.list({ id: value.id }).catch(() => undefined)
          const other = latest?.items[0]
          if (other) {
            setError('另一台设备已更新笔记，你的输入已保留。')
            setRemote(other)
          } else if (latest) setError('笔记已删除，请先复制保留你的输入。')
        }
      } else setError(status === 404 ? '原文或标注已失效' : '保存失败，请重试')
    } finally {
      setBusy(false)
    }
  }
  const quote = value.anchor?.exact || value.anchor?.excerpt
  return (
    <MarkDialog title={title} busy={busy} close={cancel}>
      {discard ? (
        <>
          <p>笔记尚未保存，确定放弃修改？</p>
          <div className="markActions">
            <button onClick={close}>放弃修改</button>
            <button className="markPrimary" onClick={() => setDiscard(false)}>
              继续编辑
            </button>
          </div>
        </>
      ) : (
        <>
          {quote && <div className="markQuote">{quote}</div>}
          {remove ? (
            <p>{note ? '删除后无法恢复这条私人笔记。' : '确认删除？关联位置的其他标注会保留。'}</p>
          ) : (
            <>
              {relink && <p>保存后将使用这里的新位置。</p>}
              {note && (
                <>
                  <textarea
                    aria-label="私人笔记"
                    value={value.noteText}
                    placeholder="写下只有自己能看到的想法…"
                    disabled={busy}
                    onChange={(e) => setValue({ ...value, noteText: e.target.value })}
                  />
                  <div className="markMeta">
                    <span>{dirty ? '尚未保存' : '仅自己可见'}</span>
                    <span>{length} / 5000</span>
                  </div>
                </>
              )}
              {value.kind === 'highlight' && (
                <div className="markActions">
                  {(Object.keys(colors) as Color[]).map((color) => (
                    <button
                      key={color}
                      disabled={busy}
                      onClick={() => setValue({ ...value, color })}
                      aria-pressed={value.color === color}
                    >
                      <i className="markSwatch" data-color={color} />
                      {colors[color]}
                    </button>
                  ))}
                </div>
              )}
            </>
          )}
          {error && <p role="alert">{error}</p>}
          {remote && (
            <>
              <strong>云端版本</strong>
              <p className="markNote">{remote.noteText}</p>
              <button
                onClick={() => {
                  setValue({ ...remote, noteText: value.noteText })
                  setRemote(undefined)
                  setError('已保留本地文字，请核对后保存。')
                }}
              >
                以云端版本为基础继续编辑
              </button>
            </>
          )}
          <div className="markActions markEnd">
            <button disabled={busy} onClick={cancel}>
              取消
            </button>
            <button
              className="markPrimary"
              disabled={
                busy || !!remote || (!remove && note && (!value.noteText.trim() || length > 5000))
              }
              onClick={save}
            >
              {busy ? '正在保存…' : remove ? '确认删除' : '保存'}
            </button>
          </div>
        </>
      )}
    </MarkDialog>
  )
}

type Props = {
  items: Mark[]
  open: (m: Mark) => void
  edit: (e: EditMark) => void
  stale?: (m: Mark) => boolean
  relink?: (m: Mark) => void
  filter?: (articleId: string) => void
}
const icons = { bookmark: BookOutlined, highlight: HighlightOutlined, note: EditOutlined }
export function MarkCards({ items, open, edit, filter, stale, relink }: Props) {
  return (
    <div className="markCards">
      {items.map((m) => {
        const Icon = icons[m.kind]
        const available = m.availability === 'available'
        const quote = m.anchor?.exact || m.anchor?.excerpt
        const missing = stale?.(m)
        return (
          <article key={m.id} className="markCard">
            <div className="markMeta">
              <span>
                <Icon /> {kinds[m.kind]}{' '}
                {m.color && (
                  <i className="markSwatch" data-color={m.color} title={colors[m.color]} />
                )}
              </span>
              <time dateTime={m.updatedAt}>
                {new Date(m.updatedAt).toLocaleDateString('zh-CN', { timeZone: 'Asia/Shanghai' })}
              </time>
            </div>
            {!stale && (
              <strong>
                {available ? m.title : m.availability === 'deleted' ? '原文已删除' : '原文暂不可见'}
              </strong>
            )}
            {quote && <div className="markQuote">{quote}</div>}
            {m.noteText && <p className="markNote">{m.noteText}</p>}
            <div className="markActions">
              {missing ? (
                <>
                  <span>原文已变更</span>
                  <button onClick={() => relink?.(m)}>重新关联</button>
                </>
              ) : (
                available && (
                  <button onClick={() => open(m)}>{m.anchor ? '定位原文' : '打开文章'}</button>
                )
              )}
              {available && filter && <button onClick={() => filter(m.articleId)}>仅看本篇</button>}
              {m.kind !== 'bookmark' && (
                <button onClick={() => edit({ draft: m })}>
                  {m.kind === 'note' ? '编辑' : '改色'}
                </button>
              )}
              <button onClick={() => edit({ draft: m, remove: m })}>删除</button>
            </div>
          </article>
        )
      })}
    </div>
  )
}
