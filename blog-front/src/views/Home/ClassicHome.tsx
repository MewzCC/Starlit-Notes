import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { Modal } from 'antd'
import {
  CloseOutlined,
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
import { useArticles } from '../../components/Article/useArticles'
import { ArticleListStatus } from '../../components/Article/ArticleList'
import './home-page.css'

const ArticlePage = lazy(() => import('../Article/ArticlePage'))
type Props = { onNavigate: (route: Route) => void; id?: string; onClose: () => void }
type Reaction = { likes: number; isLiked: boolean }

export default function ClassicHome(props: Props) {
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
      <nav aria-label="文章分类" className="noteFilters">
        {[{ id: '', name: '全部' }, ...categories].map((c) => (
          <button
            key={c.id}
            aria-pressed={category === c.id}
            onClick={() => {
              setCategory(c.id)
              window.scrollTo(0, 0)
            }}
          >
            {c.name}
          </button>
        ))}
      </nav>
      <Feed key={category} {...props} category={category} />
    </main>
  )
}

function Feed({ category, id, onNavigate, onClose }: Props & { category: string }) {
  const results = useArticles({ category: category || undefined }, 20)
  const { articles } = results
  const [reactions, setReactions] = useState<Record<string, Reaction>>({})
  const [busy, setBusy] = useState('')
  const grid = useRef<HTMLDivElement>(null)
  const [columns, setColumns] = useState(4)
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => {
      const width = entry.contentRect.width
      setColumns(width < 620 ? 2 : width < 920 ? 3 : width < 1440 ? 4 : 5)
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
  const stacks = Array.from({ length: columns }, () => ({
    height: 0,
    items: [] as { a: ArticleSummary; ratio: number }[],
  }))
  articles.forEach((a, i) => {
    const ratio = [0.72, 1.12, 0.77, 1.22, 1, 0.82, 1.14, 0.9][i % 8]
    const stack = stacks.reduce((x, y) => (x.height <= y.height ? x : y))
    stack.items.push({ a, ratio })
    stack.height += 1 / ratio + 0.34
  })
  return (
    <>
      <div className="noteGrid" ref={grid}>
        {stacks.map(({ items }, i) => (
          <div key={i}>
            {items.map(({ a, ratio }) => {
              const r = reactions[a.id] ?? a
              const liked = 'isLiked' in r && !!r.isLiked
              return (
                <article key={a.id}>
                  <button className="noteCard" onClick={() => open(a.id)}>
                    <span style={{ aspectRatio: ratio }}>
                      <img
                        loading="lazy"
                        src={a.cover || noteCover(a.id)}
                        alt=""
                        onError={(e) => {
                          if (a.cover && e.currentTarget.getAttribute('src') === a.cover)
                            e.currentTarget.src = noteCover(a.id)
                        }}
                      />
                    </span>
                    <strong>{a.title}</strong>
                  </button>
                  <footer>
                    <img src={a.author.avatar || '/starlit-96.png'} alt="" />
                    {a.author.name}
                    <button
                      aria-label={'点赞 ' + a.title}
                      aria-pressed={liked}
                      disabled={!!busy}
                      onClick={() => like(a.id)}
                    >
                      {liked ? <HeartFilled /> : <HeartOutlined />}
                      {r.likes.toLocaleString()}
                    </button>
                  </footer>
                </article>
              )
            })}
          </div>
        ))}
      </div>
      <ArticleListStatus results={results} empty="还没有发布文章。" />
      {id && (
        <Modal
          open
          centered
          className="noteModal"
          rootClassName="noteLayer"
          getContainer={false}
          width="min(1140px, 82vw)"
          closable={false}
          footer={null}
          onCancel={onClose}
          aria-label="文章详情"
        >
          <button className="noteExit" onClick={onClose} aria-label="关闭文章">
            <CloseOutlined />
          </button>
          {prev && (
            <button className="notePrevious" aria-label="上一篇" onClick={() => open(prev.id)}>
              <LeftOutlined />
            </button>
          )}
          {next && (
            <button className="noteNext" aria-label="下一篇" onClick={() => open(next.id)}>
              <RightOutlined />
            </button>
          )}
          <Suspense fallback={<div className="journalStatus">正在加载…</div>}>
            <ArticlePage
              key={id}
              id={id}
              onNavigate={onNavigate}
              note
              onReaction={(r) => update(id, r)}
            />
          </Suspense>
        </Modal>
      )}
    </>
  )
}
