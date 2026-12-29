import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react'
import {
  HeartFilled,
  HeartOutlined,
  BookFilled,
  BookOutlined,
  MessageOutlined,
  ShareAltOutlined,
  LeftOutlined,
  RightOutlined,
  ExpandOutlined,
  CompressOutlined,
} from '@ant-design/icons'
import type { ArticleDetail } from '../../types/api'
import type { Route } from '../../types/route'
import { noteCover } from '../../utils/noteCover'
import './note-reader.css'

type Props = {
  article: ArticleDetail
  children: ReactNode
  discussion: ReactNode
  count: number
  progress: RefObject<HTMLDivElement>
  onNavigate: (r: Route) => void
  onLike: () => Promise<unknown>
  onFavorite: () => Promise<unknown>
  onShare: () => Promise<unknown>
}
export default function NoteReader({
  article: a,
  children,
  discussion,
  count,
  progress,
  onNavigate,
  onLike,
  onFavorite,
  onShare,
}: Props) {
  const scroll = useRef<HTMLDivElement>(null)
  const [images, setImages] = useState([a.cover || noteCover(a.id)])
  const [frame, setFrame] = useState(0)
  const [wide, setWide] = useState(false)
  const [busy, setBusy] = useState(false)
  const touch = useRef(0)
  useEffect(() => {
    const urls = Array.from(
      scroll.current!.querySelectorAll<HTMLImageElement>('.articleContent img'),
      (el) => el.getAttribute('src') || '',
    ).filter(Boolean)
    if (urls.length) setImages([...new Set([a.cover, ...urls].filter(Boolean))])
  }, [a.cover])
  const run = async (action: () => Promise<unknown>) => {
    if (busy) return
    setBusy(true)
    try {
      await action()
    } catch {
      /* request interceptor */
    } finally {
      setBusy(false)
    }
  }
  const move = (delta: number) => setFrame((i) => (i + delta + images.length) % images.length)
  const comment = () =>
    scroll.current
      ?.querySelector<HTMLTextAreaElement>('.commentSection > .commentInput textarea')
      ?.focus()
  return (
    <article className={'noteReader' + (wide ? ' isWide' : '')}>
      <div className="noteScroll" ref={scroll}>
        <div
          className="notePhoto"
          onTouchStart={(e) => (touch.current = e.touches[0].clientX)}
          onTouchEnd={(e) => {
            const dx = touch.current - e.changedTouches[0].clientX
            if (Math.abs(dx) > 50) move(Math.sign(dx))
          }}
        >
          <img
            src={images[frame]}
            alt={a.title}
            key={frame}
            onError={(e) => {
              const fallback = noteCover(a.id)
              if (e.currentTarget.getAttribute('src') !== fallback) e.currentTarget.src = fallback
            }}
          />
          {images.length > 1 && (
            <>
              <span>
                {frame + 1}/{images.length}
              </span>
              <button aria-label="上一张" onClick={() => move(-1)}>
                <LeftOutlined />
              </button>
              <button aria-label="下一张" onClick={() => move(1)}>
                <RightOutlined />
              </button>
            </>
          )}
        </div>
        <div className="noteCopy">
          <div ref={progress} className="noteProgress" />
          <header>
            <img src={a.author.avatar || '/starlit-96.png'} alt="" />
            <div>
              {a.author.name}{' '}
              <time>
                {new Date(a.publishDate).toLocaleDateString('zh-CN')} · {a.views} 阅读
              </time>
            </div>
            <button
              title={wide ? '恢复图文' : '专注阅读'}
              onClick={() => setWide(!wide)}
              aria-label={wide ? '恢复图文' : '专注阅读'}
            >
              {wide ? <CompressOutlined /> : <ExpandOutlined />}
            </button>
          </header>
          <h1>{a.title}</h1>
          {children}
          <div className="articleTags">
            {a.tags.map((tag) => (
              <button
                key={tag}
                onClick={() => onNavigate({ name: 'tag', params: { id: tag, name: tag } })}
              >
                #{tag}
              </button>
            ))}
          </div>
          {discussion}
        </div>
      </div>
      <footer>
        <button onClick={comment}>说点什么…</button>
        <button aria-label="点赞" aria-pressed={a.isLiked} onClick={() => run(onLike)}>
          {a.isLiked ? <HeartFilled /> : <HeartOutlined />}
          {a.likes}
        </button>
        <button aria-label="收藏" aria-pressed={a.isFavorited} onClick={() => run(onFavorite)}>
          {a.isFavorited ? <BookFilled /> : <BookOutlined />}
          {a.favorites}
        </button>
        <button aria-label="评论" onClick={comment}>
          <MessageOutlined />
          {count}
        </button>
        <button aria-label="复制文章链接" onClick={onShare}>
          <ShareAltOutlined />
        </button>
      </footer>
    </article>
  )
}
