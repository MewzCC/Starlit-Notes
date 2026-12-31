import { Avatar, Button, Collapse, Input, Modal } from 'antd'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import {
  ArrowLeftOutlined,
  ArrowRightOutlined,
  CalendarOutlined,
  EyeOutlined,
  MessageOutlined,
} from '@ant-design/icons'
import ReactMarkdown from 'react-markdown'
import { mediaURL, recoverImage } from '../../utils/media'
import { publishTime } from '../../utils/publishTime'
import rehypeHighlight from 'rehype-highlight'
import remarkGfm from 'remark-gfm'
import 'highlight.js/styles/atom-one-dark.css'
import ArticleActions from '../../components/Article/ArticleActions'
import CommentSection from '../../components/Article/CommentSection'
import { message } from '../../components/Message/MessageProvider'
import {
  createArticleComment,
  favoriteArticle,
  getArticleComments,
  getArticleDetail,
  likeArticle,
} from '../../api/article'
import { deleteComment, likeComment, reportComment } from '../../api/comment'
import type { ArticleDetail, Comment } from '../../types/api'
import type { Route } from '../../types/route'
import StationArt from '../Drive/StationArt'
import JournalResources from './JournalResources'
import { routeToUrl } from '../../utils/routing'
import ReadingTools from './ReadingTools'
import { useReadingStore } from '../../stores/readingStore'
import { demoReading, readingSession, readingAPI, type ArticleState } from '../../api/reading'
import { pendingSave } from './readingSync'
import { useUserStore } from '../../stores/userStore'
import './article-page.css'
import { useOpenNote } from '../../components/Assistant/answers'
import NoteReader from './NoteReader'

export type ArticlePageProps = {
  id: string
  note?: boolean
  onReaction?: (value: Pick<ArticleDetail, 'likes' | 'isLiked'>) => void
  onBack?: () => void
  onNavigate: (route: Route) => void
}

function sourceLines() {
  return (tree: import('hast').Root) => {
    for (const node of tree.children) {
      if (node.type === 'element' && node.position)
        node.properties['data-source-line'] = node.position.start.line
    }
  }
}
function withoutDuplicateTitle({ title, content }: ArticleDetail) {
  const first = content.match(/^\s*#\s+([^\n]+)\n?/)
  return first && first[1].trim() === title.trim()
    ? first[0].replace(/[^\n]/g, '') + content.slice(first[0].length)
    : content
}

// Prefer a natural line break after Chinese punctuation on longer titles.
function readingTitle(title: string): ReactNode {
  const split = title.match(/^(.{4,13}?[，。！？])(.{4,16})$/u)
  return split ? (
    <>
      <span>{split[1]}</span>
      <span>{split[2]}</span>
    </>
  ) : (
    title
  )
}

function commentCount(comments: Comment[]): number {
  return comments.reduce((total, comment) => total + 1 + commentCount(comment.replies ?? []), 0)
}

export default function ArticlePage({
  id,
  onNavigate,
  onBack,
  note,
  onReaction,
}: ArticlePageProps) {
  const [initialReading, setInitialReading] = useState<{
    signal: AbortSignal
    request: Promise<ArticleState | null>
  }>()
  const [loading, setLoading] = useState(true)
  const [article, setArticle] = useState<ArticleDetail | null>(null)
  const [comments, setComments] = useState<Comment[]>([])
  const [commentError, setCommentError] = useState(false)
  const [reload, setReload] = useState(0)
  const [repliesVersion, setRepliesVersion] = useState(0)
  const [headings, setHeadings] = useState<HTMLHeadingElement[]>([])
  const progress = useRef<HTMLDivElement>(null)
  const body = useRef<HTMLDivElement>(null)
  const hasArticle = !!article
  useEffect(() => {
    if (!article || (article.status && article.status !== 'approved')) return
    const siteTitle =
      document.querySelector<HTMLMetaElement>('meta[property="og:site_name"]')?.content ||
      '星夜随笔'
    document.title = article.title + ' · ' + siteTitle
    useOpenNote.setState({ note: article })
    return () => {
      document.title = siteTitle
      useOpenNote.setState({ note: undefined })
    }
  }, [article])
  const account = useUserStore((state) => state.userInfo?.id ?? null)
  const sessionId = useReadingStore((s) => s.sessionId)

  useEffect(() => {
    let active = true
    setLoading(true)
    setArticle(null)
    setComments([])
    setCommentError(false)
    // A detail request counts as a view. Skip effects discarded by StrictMode.
    queueMicrotask(async () => {
      if (!active) return
      try {
        // Fetch privately in parallel. A pending save must finish before reading its revision.
        if ((account || demoReading) && !pendingSave(id)) {
          setInitialReading({
            signal: readingSession(),
            request: readingAPI.state(id).catch(() => null),
          })
        } else setInitialReading(undefined)
        const { data } = await getArticleDetail(id, true)
        if (active && data.code === 200) setArticle(data.data)
      } catch {
        if (active) setArticle(null)
      } finally {
        if (active) setLoading(false)
      }
    })
    return () => {
      active = false
    }
  }, [id, reload, account])

  useEffect(() => {
    let active = true
    queueMicrotask(async () => {
      if (!active) return
      try {
        const { data } = await getArticleComments(id, true)
        if (!active) return
        if (data.code === 200) setComments(data.data)
        setCommentError(data.code !== 200)
      } catch {
        if (active) setCommentError(true)
      }
    })
    return () => {
      active = false
    }
  }, [id, repliesVersion, reload, account])

  useEffect(() => {
    const content = body.current
    if (!hasArticle || !content) return
    setHeadings(Array.from(content.querySelectorAll('h2')))
  }, [hasArticle, id])
  const citation = useOpenNote((state) => state.citation)
  useEffect(() => {
    if (!citation || citation.id !== article?.id || !body.current) return
    const nodes = Array.from(body.current.querySelectorAll<HTMLElement>('[data-source-line]'))
    const target =
      nodes.filter((node) => Number(node.dataset.sourceLine) <= citation.line).at(-1) ?? nodes[0]
    const frame = requestAnimationFrame(() => {
      target?.scrollIntoView({ block: 'center' })
      if (!matchMedia('(prefers-reduced-motion: reduce)').matches)
        target?.animate(
          [
            { backgroundColor: getComputedStyle(target).getPropertyValue('--accent-soft') },
            { backgroundColor: 'transparent' },
          ],
          2500,
        )
      useOpenNote.setState({ citation: undefined })
    })
    return () => cancelAnimationFrame(frame)
  }, [article, citation])

  const handleLike = async () => {
    const { data } = await likeArticle(id)
    if (data.code !== 200) return message.error(data.message || '点赞失败')
    const { likes, isLiked } = data.data
    onReaction?.({ likes, isLiked })
    setArticle((prev) => prev && { ...prev, likes, isLiked })
  }

  const handleFavorite = async () => {
    const { data } = await favoriteArticle(id)
    if (data.code !== 200) return message.error(data.message || '收藏失败')
    const { favorites, isFavorited } = data.data
    setArticle((prev) => prev && { ...prev, favorites, isFavorited })
  }

  const [modal, context] = Modal.useModal()
  const handleShare = async () => {
    const url = new URL(window.location.pathname, window.location.origin)
    url.search = routeToUrl({ name: 'article', params: { id } })
    try {
      await navigator.clipboard.writeText(url.href)
      message.success('已复制文章链接')
    } catch {
      modal.info({
        title: '复制文章链接',
        getContainer: false,
        content: (
          <Input
            aria-label="文章链接"
            value={url.href}
            readOnly
            onFocus={(e) => e.target.select()}
          />
        ),
      })
    }
  }

  const refreshComments = () => setRepliesVersion((n) => n + 1)

  const handleAddComment = async (content: string, parentId?: string, replyToId?: string) => {
    const { data } = await createArticleComment(id, { content, parentId, replyToId })
    if (data.code !== 200) {
      message.error(data.message || '评论未送达，请重试')
      return false
    }
    refreshComments()
    message.success(parentId ? '回复已发送' : '评论已发送')
    return true
  }

  const handleLikeComment = async (commentId: string) => {
    const { data } = await likeComment(commentId)
    if (data.code !== 200) return message.error(data.message || '点赞失败')
    refreshComments()
  }

  const handleDeleteComment = async (commentId: string) => {
    const { data } = await deleteComment(commentId)
    if (data.code !== 200) return message.error(data.message || '未能删除评论')
    refreshComments()
    message.success('评论已删除')
  }

  const handleReportComment = async (commentId: string) => {
    const { data } = await reportComment(commentId)
    if (data.code !== 200) return message.error(data.message || '举报失败')
    refreshComments()
    message.success(
      import.meta.env.DEV && import.meta.env.MODE === 'demo'
        ? '已模拟举报，未实际提交'
        : '举报已提交',
    )
  }

  const archive = () => onNavigate({ name: 'archive' })
  const goBack =
    onBack ?? (() => (window.history.state?.name === 'article' ? window.history.back() : archive()))
  if (loading)
    return (
      <main className="journalMain journalStatus" role="status">
        正在打开文章…
      </main>
    )
  if (!article)
    return (
      <main className="journalMain journalStatus" role="alert">
        <h2>文章暂时无法打开</h2>
        <div className="journalTools">
          <Button type="text" rootClassName="uiAction" className="journalChip" onClick={archive}>
            浏览归档
          </Button>
          <Button
            type="text"
            rootClassName="uiAction"
            className="journalChip"
            onClick={() => setReload((n) => n + 1)}
          >
            重新加载
          </Button>
        </div>
      </main>
    )

  const outline = headings.map((heading, i) => (
    <Button
      type="text"
      rootClassName="uiAction"
      key={i}
      onClick={() =>
        heading.scrollIntoView({
          behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
        })
      }
    >
      <span>{String(i + 1).padStart(2, '0')}</span>
      {heading.textContent}
    </Button>
  ))
  const markdown = (
    <>
      <ReadingTools
        key={sessionId}
        article={article}
        initial={initialReading?.signal === readingSession() ? initialReading.request : undefined}
        body={body}
        bar={progress}
        login={() => onNavigate({ name: 'auth' })}
      />
      <div ref={body} className="articleContent journalMarkdown">
        <ReactMarkdown
          remarkPlugins={[remarkGfm]}
          rehypePlugins={[rehypeHighlight, sourceLines]}
          components={{
            img: ({ src, alt, title }) =>
              src ? (
                <img
                  src={mediaURL(src)}
                  data-original={src}
                  alt={alt}
                  title={title}
                  loading="lazy"
                  decoding="async"
                  onError={(e) => recoverImage(e.currentTarget, src)}
                />
              ) : null,
          }}
        >
          {withoutDuplicateTitle(article)}
        </ReactMarkdown>
      </div>
    </>
  )
  const discussion = (
    <>
      {context}{' '}
      {commentError && (
        <div className="journalStatus" role="alert">
          <p>暂时无法加载评论</p>
          <Button
            type="text"
            rootClassName="uiAction"
            className="journalChip"
            onClick={() => refreshComments()}
          >
            重新加载
          </Button>
        </div>
      )}
      <CommentSection
        comments={comments}
        onAddComment={handleAddComment}
        onLikeComment={handleLikeComment}
        onDeleteComment={handleDeleteComment}
        onReportComment={handleReportComment}
      />
    </>
  )
  if (note)
    return (
      <NoteReader
        article={article}
        onNavigate={onNavigate}
        onLike={handleLike}
        onFavorite={handleFavorite}
        onShare={handleShare}
        count={commentError ? article.comments : commentCount(comments)}
        progress={progress}
        discussion={discussion}
      >
        {markdown}
      </NoteReader>
    )
  return (
    <main className="journalMain articlePageRoot">
      <div ref={progress} className="articleReading" aria-hidden="true" />
      <article className="articleMain">
        <Button
          type="text"
          rootClassName="uiAction"
          className="articleBackBtn journalChip"
          onClick={goBack}
        >
          <ArrowLeftOutlined />
          返回
        </Button>
        <header className="articleHeader">
          <div className="articleTags">
            {article.tags.map((tag) => (
              <Button
                type="text"
                rootClassName="uiAction"
                key={tag}
                onClick={() => onNavigate({ name: 'tag', params: { id: tag, name: tag } })}
              >
                #{tag}
              </Button>
            ))}
          </div>
          <h1 className="articleTitle">{readingTitle(article.title)}</h1>
          <div className="articleMeta">
            <span>
              <Avatar size={30} src={article.author.avatar || undefined}>
                {article.author.name.slice(0, 1)}
              </Avatar>
              {article.author.name}
            </span>
            <time dateTime={article.publishDate} title="发布时间（北京时间）">
              <CalendarOutlined />
              {publishTime(article.publishDate)}
            </time>
            <span>
              <EyeOutlined />
              {article.views} 阅读
            </span>
            <span>
              <MessageOutlined />
              {commentError ? article.comments : commentCount(comments)} 评论
            </span>
          </div>
        </header>
        {article.cover && (
          <img
            className="articleCover"
            src={mediaURL(article.cover)}
            alt=""
            onError={(e) => recoverImage(e.currentTarget, article.cover, article.id)}
          />
        )}
        {onBack && headings.length > 1 && (
          <Collapse
            ghost
            className="journalOutline"
            items={[
              {
                key: 'content',
                label: <>本篇目录 · {headings.length}节</>,
                children: (
                  <>
                    <nav aria-label="本篇目录">{outline}</nav>
                  </>
                ),
              },
            ]}
          />
        )}
        {markdown}
        <ArticleActions
          article={article}
          onLike={handleLike}
          onFavorite={handleFavorite}
          onShare={handleShare}
        />
        {onBack && <JournalResources article={article} onNavigate={onNavigate} />}
        {discussion}
      </article>
      <aside className="articleSide">
        <StationArt id="notes" />
        {headings.length > 1 && (
          <nav aria-label="本篇目录">
            <h2>本篇目录</h2>
            {outline}
          </nav>
        )}
        <Button type="text" rootClassName="uiAction" className="journalChip" onClick={archive}>
          查看全部文章 <ArrowRightOutlined />
        </Button>
      </aside>
    </main>
  )
}
