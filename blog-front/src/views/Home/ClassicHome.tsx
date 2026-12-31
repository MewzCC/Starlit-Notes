import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { Button, Modal } from 'antd'
import {
  CloseOutlined,
  CompressOutlined,
  ExpandOutlined,
  LeftOutlined,
  RightOutlined,
  HeartOutlined,
  HeartFilled,
} from '@ant-design/icons'
import { getAllCategories } from '../../api/meta'
import { likeArticle } from '../../api/article'
import type { Category, ArticleSummary } from '../../types/api'
import type { Route } from '../../types/route'
import { noteCover } from '../../utils/noteCover'
import { previewSources, recoverImage } from '../../utils/media'
import { useArticles } from '../../components/Article/useArticles'
import { useUserStore } from '../../stores/userStore'
import PinnedArticle from '../../components/Article/PinnedArticle'
import { ArticleListStatus } from '../../components/Article/ArticleList'
import './home-page.css'

const ArticlePage = lazy(() => import('../Article/ArticlePage'))
// Keep the hit area still while the image tilts under the pointer.
function tilt(event: React.PointerEvent<HTMLElement>) {
  if (
    event.pointerType !== 'mouse' ||
    !matchMedia('(hover:hover) and (prefers-reduced-motion:no-preference)').matches
  )
    return
  const photo = event.currentTarget.firstElementChild as HTMLElement
  const box = event.currentTarget.getBoundingClientRect()
  const x = Math.min(1, Math.max(0, (event.clientX - box.left) / photo.offsetWidth))
  const y = Math.min(1, Math.max(0, (event.clientY - box.top) / photo.offsetHeight))
  photo.style.setProperty('--rx', (0.5 - y) * 6 + 'deg')
  photo.style.setProperty('--ry', (x - 0.5) * 7 + 'deg')
  photo.style.setProperty('--px', x * 100 + '%')
  photo.style.setProperty('--py', y * 100 + '%')
}

type Props = {
  assistantHost?: (host: HTMLDivElement | null) => void
  onNavigate: (route: Route) => void
  id?: string
  onClose: () => void
}
type Reaction = { likes: number; isLiked: boolean }

export default function ClassicHome(props: Props) {
  const actor = useUserStore((s) => s.userInfo?.id ?? 'guest')
  const [list, setList] = useState(() => localStorage.getItem('notes-layout') === 'list')
  const [categories, setCategories] = useState<Category[]>([])
  const [category, setCategory] = useState('')
  useEffect(() => {
    let live = true
    void getAllCategories()
      .then(({ data }) => {
        if (live && data.code === 200) setCategories(data.data)
      })
      .catch(() => {})
    return () => {
      live = false
    }
  }, [])
  return (
    <main className="noteHome">
      <div className="noteToolbar">
        <nav aria-label="文章分类" className="noteFilters">
          {[{ id: '', name: '全部' }, ...categories].map((c) => (
            <Button
              type="text"
              key={c.id}
              title={c.name}
              aria-pressed={category === c.id}
              onClick={() => {
                setCategory(c.id)
                window.scrollTo(0, 0)
              }}
            >
              {c.name}
            </Button>
          ))}
        </nav>
        <div className="noteLayouts" role="group" aria-label="排列方式">
          {['瀑布流', '列表'].map((name, i) => (
            <Button
              type="text"
              key={name}
              title={name}
              aria-label={name}
              aria-pressed={list === !!i}
              onClick={() => {
                setList(!!i)
                localStorage.setItem('notes-layout', i ? 'list' : 'grid')
                window.scrollTo(0, 0)
              }}
            >
              <svg
                aria-hidden="true"
                width="18"
                height="18"
                viewBox="0 0 20 20"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.65"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                {i ? (
                  <path d="M3 4h1m4 0h9M3 10h1m4 0h9M3 16h1m4 0h9" />
                ) : (
                  <path d="M2 2h6v9H2zM12 2h6v5h-6zM2 15h6v3H2zM12 11h6v7h-6z" />
                )}
              </svg>
            </Button>
          ))}
        </div>
      </div>
      <Feed list={list} key={category + ':' + actor} {...props} category={category} />
    </main>
  )
}

// Use the entire modal so the reader, arrows and close button stay together.
function useReaderFullscreen(open: boolean) {
  const [target, setTarget] = useState<HTMLElement | null>(null)
  useEffect(() => {
    if (!open) {
      setTarget(null)
      return
    }
    if (!target) return
    const sync = () => {
      if (!document.fullscreenElement) setTarget(null)
    }
    const escape = (event: KeyboardEvent) => {
      if (
        event.key !== 'Escape' ||
        event.isComposing ||
        event.defaultPrevented ||
        target?.querySelector('[data-site-dialog]')
      )
        return
      if (document.fullscreenElement && document.fullscreenElement !== target) return
      event.preventDefault()
      event.stopPropagation()
      setTarget(null)
    }
    document.addEventListener('fullscreenchange', sync)
    document.addEventListener('keydown', escape, true)
    return () => {
      document.removeEventListener('fullscreenchange', sync)
      document.removeEventListener('keydown', escape, true)
      if (document.fullscreenElement === target) void document.exitFullscreen().catch(() => {})
    }
  }, [open, target])

  function toggle(button: HTMLElement) {
    if (target) return setTarget(null)
    const modal = button.closest<HTMLElement>('.noteModal')
    if (!modal) return
    setTarget(modal)
    // Keep the viewport layout if the browser or embedded view denies native fullscreen.
    if (document.fullscreenEnabled && !document.fullscreenElement)
      void modal.requestFullscreen().catch(() => {})
  }
  return { fullscreen: !!target, toggle }
}

function Feed({
  assistantHost,
  list,
  category,
  id,
  onNavigate,
  onClose,
}: Props & { category: string; list: boolean }) {
  const results = useArticles({ category: category || undefined, feed: !category || undefined }, 20)
  const { articles } = results
  const [reactions, setReactions] = useState<Record<string, Reaction>>({})
  const [busy, setBusy] = useState('')
  const [closingId, setClosingId] = useState<string>()
  const closing = !!id && closingId === id
  const close = () => setClosingId(id)
  const { fullscreen, toggle } = useReaderFullscreen(!!id && !closing)
  const fullscreenLabel = fullscreen ? '退出全屏' : '全屏阅读'
  const motion = matchMedia('(prefers-reduced-motion: reduce)').matches ? '' : undefined
  useEffect(() => {
    if (!id) setClosingId(undefined)
  }, [id])
  const grid = useRef<HTMLDivElement>(null)
  const [columns, setColumns] = useState(() => {
    const w = document.querySelector('.bootGrid')?.clientWidth || window.innerWidth
    return w < 720 ? 2 : w < 1190 ? 3 : w < 1570 ? 4 : 5
  })
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => {
      const width = entry.contentRect.width
      setColumns(width < 720 ? 2 : width < 1190 ? 3 : width < 1570 ? 4 : 5)
    })
    observer.observe(grid.current!)
    return () => observer.disconnect()
  }, [])
  const open = (id: string) => onNavigate({ name: 'article', params: { id } })
  const update = (key: string, r: Reaction) =>
    setReactions((prev) => ({ ...prev, [key]: { likes: r.likes, isLiked: r.isLiked } }))
  const like = async (key: string) => {
    if (busy) return
    setBusy(key)
    try {
      const { data } = await likeArticle(key)
      if (data.code === 200) update(key, data.data)
    } catch {
      /* request interceptor */
    } finally {
      setBusy('')
    }
  }
  const at = articles.findIndex((a) => a.id === id)
  const prev = articles[at - 1]
  const next = at >= 0 ? articles[at + 1] : undefined
  useEffect(() => {
    if (
      id &&
      at === articles.length - 1 &&
      at >= 0 &&
      articles.length < results.total &&
      !results.pending &&
      !results.failed
    )
      results.next()
  }, [id, at, articles.length, results])
  const pinned = !category && articles[0]?.pinned ? articles[0] : undefined
  const cards = pinned ? articles.slice(1) : articles
  const stacks = Array.from({ length: list ? 1 : columns }, () => ({
    height: 0,
    items: [] as { a: ArticleSummary; ratio: number; index: number }[],
  }))
  cards.forEach((a, i) => {
    const ratio = [0.96, 1.36, 0.83, 1.13, 1.45, 1.06, 1.24, 0.9][i % 8]
    const stack = stacks.reduce((x, y) => (x.height <= y.height ? x : y))
    stack.items.push({ a, ratio, index: i })
    stack.height += 1 / ratio + 0.34
  })
  return (
    <>
      {pinned && <PinnedArticle article={pinned} onOpen={open} />}
      <div className={list ? 'noteGrid noteList' : 'noteGrid'} ref={grid}>
        {stacks.map(({ items }, i) => (
          <div key={i}>
            {items.map(({ a, ratio, index }) => {
              const r = reactions[a.id] ?? a
              const liked = 'isLiked' in r && !!r.isLiked
              const firstRow = index < (list ? 2 : columns)
              const cover = a.cover || noteCover(a.id)
              return (
                <article
                  key={a.id}
                  style={
                    firstRow
                      ? { animation: 'none' }
                      : { animationDelay: Math.min(5, index) * 45 + 'ms' }
                  }
                >
                  <Button
                    type="text"
                    onPointerMove={list ? undefined : tilt}
                    className="noteCard"
                    aria-label={a.title}
                    onClick={() => open(a.id)}
                  >
                    <span className="notePhoto" style={{ aspectRatio: ratio }}>
                      <img
                        key={cover}
                        loading={firstRow ? 'eager' : 'lazy'}
                        {...(firstRow ? { fetchpriority: 'high' } : {})}
                        {...previewSources(cover, list)}
                        alt=""
                        onError={(e) => recoverImage(e.currentTarget, cover, a.id)}
                      />
                    </span>
                    <strong>{a.title}</strong>
                    {list && a.summary && <small>{a.summary}</small>}
                  </Button>
                  <footer>
                    {a.category && <span>{a.category}</span>}
                    <time dateTime={a.publishDate} title={a.author.name}>
                      {a.publishDate.slice(0, 10).replaceAll('-', '.')}
                    </time>
                    <Button
                      type="text"
                      aria-label={'点赞 ' + a.title}
                      aria-pressed={liked}
                      disabled={!!busy}
                      onClick={() => like(a.id)}
                    >
                      {liked ? <HeartFilled /> : <HeartOutlined />}
                      {r.likes.toLocaleString()}
                    </Button>
                  </footer>
                </article>
              )
            })}
          </div>
        ))}
      </div>
      <ArticleListStatus results={results} empty="还没有发布文章。" />
      <Modal
        open={!!id && !closing}
        destroyOnHidden
        transitionName={motion}
        maskTransitionName={motion}
        centered
        keyboard={!fullscreen}
        className={fullscreen ? 'noteModal noteFullscreen' : 'noteModal'}
        rootClassName="noteLayer"
        getContainer={false}
        width={fullscreen ? '100%' : 'min(1140px, 82vw)'}
        closable={false}
        footer={null}
        onCancel={close}
        afterClose={closing ? onClose : undefined}
        title="文章详情"
        classNames={{ header: 'uiDialogLabel' }}
      >
        <Button
          type="text"
          className="noteExpand"
          onClick={(event) => toggle(event.currentTarget)}
          title={fullscreenLabel}
          aria-label={fullscreenLabel}
          aria-pressed={fullscreen}
        >
          {fullscreen ? <CompressOutlined /> : <ExpandOutlined />}
        </Button>
        <Button type="text" className="noteExit" onClick={close} aria-label="关闭文章">
          <CloseOutlined />
        </Button>
        {prev && (
          <Button
            type="text"
            className="notePrevious"
            aria-label="上一篇"
            onClick={() => open(prev.id)}
          >
            <LeftOutlined />
          </Button>
        )}
        {next && (
          <Button
            type="text"
            className="noteNext"
            aria-label="下一篇"
            onClick={() => open(next.id)}
          >
            <RightOutlined />
          </Button>
        )}
        <Suspense fallback={<div className="journalStatus">正在加载…</div>}>
          {id && (
            <ArticlePage
              key={id}
              id={id}
              onNavigate={onNavigate}
              note
              onReaction={(r) => update(id, r)}
            />
          )}
        </Suspense>
        <div className="bot-host" ref={assistantHost} />
      </Modal>
    </>
  )
}
