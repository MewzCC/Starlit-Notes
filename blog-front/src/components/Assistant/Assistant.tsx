import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import {
  ArrowUpOutlined,
  ArrowRightOutlined,
  CloseOutlined,
  CompassOutlined,
  CompressOutlined,
  CopyOutlined,
  DeleteOutlined,
  ExpandOutlined,
  MinusOutlined,
  ReloadOutlined,
  SendOutlined,
  StopOutlined,
} from '@ant-design/icons'
import type { Route } from '../../types/route'
import { noteCover } from '../../utils/noteCover'
import { mediaURL } from '../../utils/media'
import { publishTime } from '../../utils/publishTime'
import { message } from '../Message/MessageProvider'
import Mascot from './Mascot'
import { answer, articleCards, useOpenNote, type Turn, type Destination } from './answers'
import './assistant.css'

type Props = {
  island: boolean
  dark: boolean
  route: Route
  ai: boolean
  host: HTMLElement | null
  onMap: () => void
  onNavigate: (route: Route) => void
}
function Card({ card, go }: { card: Destination; go: () => void }) {
  const route = card.route
  const fallback = route.name === 'article' ? noteCover(route.params.id) : '/notes/1.webp'
  return (
    <button
      type="button"
      className="bot-card"
      data-article={route.name === 'article' || undefined}
      title={
        route.name === 'article' ? card.title + ' · ' + card.caption + '（北京时间）' : card.title
      }
      onClick={go}
    >
      <img
        src={mediaURL(card.image || fallback)}
        alt=""
        onError={(e) => {
          if (e.currentTarget.getAttribute('src') !== fallback) e.currentTarget.src = fallback
        }}
      />
      <span>
        <strong>{card.title}</strong>
        <small>{card.caption}</small>
      </span>
      <ArrowRightOutlined />
    </button>
  )
}

export default function Assistant({ island, dark, route, ai, host, onNavigate, onMap }: Props) {
  const [phase, setPhase] = useState<'off' | 'open' | 'closing'>('off')
  const [expanded, setExpanded] = useState(false)
  const [input, setInput] = useState('')
  const [turns, setTurns] = useState<Turn[]>([])
  const [partial, setPartial] = useState('')
  const streamingRefs = useRef<Turn['references']>()
  const stick = useRef(true)
  const [pending, setPending] = useState('')
  const [confirm, setConfirm] = useState(false)

  const [offset, setOffset] = useState<{ left: number; top: number }>()
  const drag = useRef<{ dx: number; dy: number }>()
  const task = useRef<AbortController>()
  const panel = useRef<HTMLElement>(null)
  const launcher = useRef<HTMLButtonElement>(null)
  const log = useRef<HTMLDivElement>(null)
  const field = useRef<HTMLTextAreaElement>(null)
  const current = useOpenNote((state) => state.note)
  const article = route.name === 'article' && current?.id === route.params.id ? current : undefined
  const name = island ? '灯塔船长' : '纸仔'
  const opened = phase === 'open'
  const modal = route.name === 'article' || (island && route.name !== 'home')
  const last = turns.at(-1)
  const busy = !!pending
  const avatar = <Mascot island={island} />
  const options = article
    ? ['总结这篇', '摘一句话', '再推荐一篇']
    : island
      ? ['带我逛逛', '下一站', route.name === 'home' ? '看看地图' : '最新文章']
      : ['最新文章', last ? '换一篇' : '生活随笔', '前端开发']
  const close = () => {
    setPhase('closing')
    setConfirm(false)
  }
  const reset = () => {
    task.current?.abort()
    setPending('')
    setTurns([])
    setConfirm(false)
    setInput('')
    field.current?.focus()
  }
  useEffect(() => () => task.current?.abort(), [])
  useEffect(() => {
    setOffset(undefined)
    setExpanded(false)
    setPhase('off')
    setConfirm(false)
  }, [route, island])
  useEffect(() => {
    if (phase === 'off') return
    if (phase === 'closing') {
      const timer = window.setTimeout(
        () => {
          const restore = panel.current?.contains(document.activeElement)
          setPhase('off')
          if (restore) requestAnimationFrame(() => launcher.current?.focus({ preventScroll: true }))
        },
        matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 310,
      )
      return () => clearTimeout(timer)
    }
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.isComposing && e.keyCode !== 229) {
        e.preventDefault()
        e.stopPropagation()
        close()
      }
    }
    const resize = () => setOffset(undefined)
    const fit = () => {
      const viewport = window.visualViewport
      if (!viewport || !panel.current) return
      panel.current.style.setProperty('--bot-height', viewport.height + 'px')
      panel.current.style.setProperty(
        '--bot-keyboard',
        Math.max(0, innerHeight - viewport.height - viewport.offsetTop) + 'px',
      )
    }
    fit()
    window.visualViewport?.addEventListener('resize', fit)
    window.visualViewport?.addEventListener('scroll', fit)
    window.addEventListener('resize', resize)
    window.addEventListener('keydown', key, true)
    if (matchMedia('(pointer:fine)').matches) field.current?.focus({ preventScroll: true })
    else panel.current?.focus({ preventScroll: true })
    return () => {
      window.visualViewport?.removeEventListener('resize', fit)
      window.visualViewport?.removeEventListener('scroll', fit)
      window.removeEventListener('resize', resize)
      window.removeEventListener('keydown', key, true)
    }
  }, [phase])
  useEffect(() => {
    const el = log.current
    if (!opened || !el || !stick.current) return
    el.scrollTop = el.scrollHeight
    if (!pending && turns.at(-1)?.references?.length) {
      const start = el.lastElementChild?.getBoundingClientRect().top
      if (start !== undefined)
        el.scrollTop += Math.min(0, start - el.getBoundingClientRect().top - 12)
    }
  }, [turns, pending, partial, opened])
  function stopAnswer() {
    task.current?.abort()
    if (pending && partial)
      setTurns((prev) =>
        [
          ...prev,
          {
            question: pending,
            answer: partial,
            references: streamingRefs.current,
            interrupted: true,
          },
        ].slice(-20),
      )
    else if (pending) setInput(pending)
    setPartial('')
    setPending('')
  }

  async function ask(value: string, retry = false) {
    const question = value.trim()
    if (!question || busy) return
    if (island && route.name === 'home' && /^(看看|打开|查看)?(岛屿)?地图$/.test(question)) {
      setInput('')
      close()
      onMap()
      return
    }
    const history = retry ? turns.slice(0, -1) : turns
    if (retry) setTurns(history)
    setInput('')
    stick.current = true
    setPartial('')
    streamingRefs.current = undefined
    setPending(question)
    setConfirm(false)
    const controller = new AbortController()
    task.current = controller
    const { signal } = controller
    try {
      const result = await answer({
        question,
        island,
        ai,
        current: article,
        history,
        signal,
        onReferences: (refs) => {
          if (!signal.aborted) streamingRefs.current = refs
        },
        onText: (text) => {
          if (!signal.aborted) setPartial(text)
        },
      })
      if (signal.aborted) return
      setTurns([...history, { ...result, question }].slice(-20))
    } catch {
      if (!signal.aborted)
        setTurns([...history, { question, answer: '暂时连不上博客，请检查网络后重试。' }])
    } finally {
      if (!signal.aborted) {
        setPending('')
        setPartial('')
      }
    }
  }
  async function copy(text: string) {
    try {
      await navigator.clipboard.writeText(text)
      message.success('已复制回答')
    } catch {
      message.warning('请选中文字复制')
    }
  }
  const go = (dest: Route) => {
    close()
    onNavigate(dest)
  }
  const body = (
    <div
      className={'blogBot ' + (island ? 'captain' : 'paperBot') + (modal ? ' inReader' : '')}
      data-night={dark}
      data-phase={phase}
      data-writing={busy || !!input}
      onKeyDown={(e) => {
        if (e.key !== 'Tab') e.stopPropagation()
      }}
    >
      <button
        type="button"
        className="bot-launch"
        ref={launcher}
        aria-label={'打开' + name}
        aria-expanded={opened}
        aria-haspopup="dialog"
        onClick={() => {
          stick.current = true
          setPhase('open')
        }}
      >
        <span className="bot-greeting">
          {busy ? '正在翻找…' : island ? '上岛看看？' : '翻翻随笔？'}
        </span>
        {avatar}
      </button>
      {phase !== 'off' && (
        <aside
          className={'bot-panel' + (expanded ? ' is-large' : '')}
          role="dialog"
          tabIndex={-1}
          aria-label={name + '对话'}
          ref={panel}
          style={expanded ? undefined : offset}
        >
          <header className="bot-head">
            <div
              className="bot-handle"
              onPointerDown={(e) => {
                if (expanded || e.button !== 0 || innerWidth <= 760) return
                const rect = panel.current!.getBoundingClientRect()
                drag.current = { dx: e.clientX - rect.x, dy: e.clientY - rect.y }
                e.currentTarget.setPointerCapture(e.pointerId)
              }}
              onLostPointerCapture={() => {
                drag.current = undefined
              }}
              onPointerMove={(e) => {
                if (!drag.current || !panel.current) return
                setOffset({
                  left: Math.max(
                    8,
                    Math.min(
                      innerWidth - panel.current.offsetWidth - 8,
                      e.clientX - drag.current.dx,
                    ),
                  ),
                  top: Math.max(
                    8,
                    Math.min(
                      innerHeight - panel.current.offsetHeight - 8,
                      e.clientY - drag.current.dy,
                    ),
                  ),
                })
              }}
            >
              {avatar}
              <div>
                <b>{name}</b>
                <small>
                  <i />
                  {busy ? (island ? '正在探路' : '正在翻阅') : ai ? 'AI 在线' : '站内检索'}
                </small>
              </div>
            </div>
            <div className="bot-tools">
              <button
                aria-label="清空对话"
                disabled={!last && !busy}
                onClick={() => setConfirm(!confirm)}
              >
                <DeleteOutlined />
              </button>
              <button
                aria-label={expanded ? '还原窗口' : '放大窗口'}
                onClick={() => {
                  setExpanded(!expanded)
                  setOffset(undefined)
                }}
              >
                {expanded ? <CompressOutlined /> : <ExpandOutlined />}
              </button>
              <button aria-label="收起助手" onClick={close}>
                <MinusOutlined />
              </button>
              <button
                aria-label="关闭助手"
                onClick={() => {
                  stopAnswer()
                  setOffset(undefined)
                  setExpanded(false)
                  close()
                }}
              >
                <CloseOutlined />
              </button>
            </div>
          </header>
          {confirm && (
            <div className="bot-confirm">
              清空本次对话？<button onClick={() => setConfirm(false)}>取消</button>
              <button onClick={reset}>清空</button>
            </div>
          )}
          <div
            className="bot-log"
            role="log"
            aria-label="对话内容"
            onScroll={(e) => {
              const el = e.currentTarget
              stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 40
            }}
            ref={log}
          >
            {!turns.length && !busy && (
              <div className="bot-start">
                {avatar}
                <h3>{island ? '欢迎上岛！' : '想读点什么？'}</h3>
                <p>
                  {article
                    ? '正在阅读《' + article.title + '》'
                    : island
                      ? '我是灯塔船长。选一站出发，或告诉我你想读的话题。'
                      : '我是纸仔。可以问我站内文章和常见问题，点引用就能查看原文。'}
                </p>
                {island && (
                  <div className="bot-route">
                    <CompassOutlined />
                    书店
                    <span />
                    车库
                    <span />
                    风车
                  </div>
                )}
                {ai && <small>提问、最近两轮对话和匹配的公开片段可能发送给本站配置的模型。</small>}
              </div>
            )}
            {turns.map((turn, index) => (
              <div key={index + turn.question}>
                <div className="bot-question">{turn.question}</div>
                <div className="bot-reply">
                  {avatar}
                  <div>
                    <div className="bot-text">
                      {turn.answer.split(/(\[\d+\])/).map((part, i) => {
                        const ref = i % 2 === 1 && turn.references?.[Number(part.slice(1, -1)) - 1]
                        return ref ? (
                          <button
                            key={i}
                            className="bot-cite"
                            title={ref.title}
                            onClick={(e) => {
                              const group = e.currentTarget
                                .closest('.bot-reply')
                                ?.querySelector<HTMLDetailsElement>('.bot-sources')
                              const el =
                                group?.querySelectorAll('details')[Number(part.slice(1, -1)) - 1]
                              if (group && el) {
                                group.open = true
                                el.open = true
                                el.querySelector('summary')?.focus()
                              }
                            }}
                          >
                            {part}
                          </button>
                        ) : (
                          part
                        )
                      })}
                    </div>
                    {articleCards(turn).map((card, i) => (
                      <Card
                        key={i}
                        card={card}
                        go={() => {
                          if (card.route.name === 'article' && card.route.params.id === article?.id)
                            close()
                          else go(card.route)
                        }}
                      />
                    ))}
                    {!!turn.references?.length && (
                      <details className="bot-sources">
                        <summary>参考资料 · {turn.references.length} 个片段</summary>
                        {turn.references.map((ref, i) => (
                          <details key={i}>
                            <summary>
                              [{i + 1}] {ref.title}
                            </summary>
                            {ref.kind === 'article' && ref.publishDate && (
                              <small>
                                发布于{' '}
                                <time dateTime={ref.publishDate}>
                                  {publishTime(ref.publishDate)}
                                </time>
                                （北京时间）
                              </small>
                            )}
                            {ref.heading && <small>{ref.heading}</small>}
                            <div>{ref.text}</div>
                            {ref.kind === 'article' && (
                              <button
                                onClick={() => {
                                  useOpenNote.setState({ citation: { id: ref.id, line: ref.line } })
                                  if (article?.id === ref.id) close()
                                  else go({ name: 'article', params: { id: ref.id } })
                                }}
                              >
                                定位原文 <ArrowRightOutlined />
                              </button>
                            )}
                          </details>
                        ))}
                      </details>
                    )}
                    {turn.interrupted && <small>回答已停止，可重新回答</small>}
                    {turn.card && <Card card={turn.card} go={() => go(turn.card!.route)} />}
                    <div className="bot-feedback">
                      <button aria-label="复制回答" onClick={() => copy(turn.answer)}>
                        <CopyOutlined />
                      </button>
                      {index === turns.length - 1 && !busy && (
                        <button aria-label="重新回答" onClick={() => ask(turn.question, true)}>
                          <ReloadOutlined />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            ))}
            {busy && (
              <>
                <div className="bot-question">{pending}</div>
                <div className="bot-reply">
                  {avatar}
                  {partial ? (
                    <div className="bot-text bot-stream" aria-label="正在回答">
                      {partial}
                    </div>
                  ) : (
                    <div aria-label="正在回答" className="bot-dots">
                      <i />
                      <i />
                      <i />
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
          <form
            className="bot-compose"
            onSubmit={(e) => {
              e.preventDefault()
              void ask(input)
            }}
          >
            <div className="bot-chips">
              {options.map((option) => (
                <button type="button" disabled={busy} key={option} onClick={() => ask(option)}>
                  {option}
                </button>
              ))}
            </div>
            <div className="bot-entry">
              <textarea
                aria-label={'问问' + name}
                placeholder={island ? '问问船长…' : '写下你的问题…'}
                rows={1}
                ref={field}
                value={input}
                maxLength={500}
                onChange={(e) => {
                  setInput(e.target.value)
                }}
                onKeyDown={(e) => {
                  if (
                    e.key === 'Enter' &&
                    !e.shiftKey &&
                    !e.nativeEvent.isComposing &&
                    e.keyCode !== 229
                  ) {
                    e.preventDefault()
                    void ask(input)
                  }
                }}
              />
              {busy ? (
                <button type="button" aria-label="停止回答" onClick={stopAnswer}>
                  <StopOutlined />
                </button>
              ) : (
                <button aria-label="发送" disabled={!input.trim()} type="submit">
                  {island ? <SendOutlined /> : <ArrowUpOutlined />}
                </button>
              )}
            </div>
          </form>
        </aside>
      )}
    </div>
  )
  if (modal) return host ? createPortal(body, host) : null
  return body
}
