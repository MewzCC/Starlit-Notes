import SiteDialog from '../SiteDialog'
import { Button, Form, Input } from 'antd'
import { useEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react'
import {
  ArrowRightOutlined,
  CheckOutlined,
  CloseOutlined,
  FileDoneOutlined,
  LeftOutlined,
  ReloadOutlined,
} from '@ant-design/icons'
import { fetchNotifications, type Notice, type NoticeFilter } from '../../api/notifications'
import { createArticleComment } from '../../api/article'
import { useUserStore } from '../../stores/userStore'
import { useSettingsStore } from '../../stores/settingsStore'
import { noteCover } from '../../utils/noteCover'
import type { Route } from '../../types/route'
import type { InboxState } from './useInbox'
import { message } from '../Message/MessageProvider'
import './notifications.css'

type Props = { inbox: InboxState; onNavigate: (route: Route) => void; onClose?: () => void }
const tabs: Record<NoticeFilter, string> = {
  all: '全部',
  comments: '评论与回复',
  likes: '点赞',
  review: '审核',
  admin: '管理',
  unread: '未读',
}
const labels = {
  comment: '评论了你的文章',
  reply: '回复了你的评论',
  article_like: '赞了你的文章',
  comment_like: '赞了你的评论',
  approved: '已通过',
  rejected: '已驳回',
  draft: '已下架',
  guest: '写了新留言',
  report: '举报了评论',
}
function isReview(n: Notice) {
  return ['approved', 'rejected', 'draft'].includes(n.kind)
}
function sender(n: Notice) {
  return isReview(n) ? '文章审核' : n.actor
}
function face(n: Notice) {
  return isReview(n) ? (
    <span className="inboxFace">
      <FileDoneOutlined />
    </span>
  ) : n.avatar ? (
    <img className="inboxFace" src={n.avatar} alt="" />
  ) : (
    <span className="inboxFace">{n.actor.slice(0, 1)}</span>
  )
}
function dateLabel(value: string) {
  const date = new Date(value)
  return (
    <time dateTime={value} title={date.toLocaleString('zh-CN')}>
      {date.toLocaleString('zh-CN', {
        month: 'numeric',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      })}
    </time>
  )
}

export default function NotificationCenter(props: Props) {
  const { onClose, onNavigate, inbox } = props
  const admin = useUserStore((s) => s.userInfo?.roles?.includes('admin'))
  const [filter, setFilter] = useState<NoticeFilter>('all')
  const [drafts, setDrafts] = useState<Record<string, string>>({})
  const [reading, setReading] = useState(false)
  const { refresh } = inbox
  useEffect(() => {
    void refresh()
  }, [refresh])
  async function readAll() {
    setReading(true)
    if (await inbox.read()) inbox.reload()
    setReading(false)
  }
  const panel = (
    <div className="inboxPanel">
      <header>
        <h1>消息中心</h1>
        <span>{inbox.count ? inbox.count + ' 条未读' : '暂无未读'}</span>
        <Button
          type="text"
          rootClassName="uiAction"
          disabled={reading || !inbox.count}
          onClick={readAll}
        >
          <CheckOutlined /> 全部已读
        </Button>
        {onClose ? (
          <Button type="text" rootClassName="uiAction" aria-label="关闭消息" onClick={onClose}>
            <CloseOutlined />
          </Button>
        ) : (
          <Button type="text" rootClassName="uiAction" aria-label="刷新消息" onClick={inbox.reload}>
            <ReloadOutlined />
          </Button>
        )}
      </header>
      <nav aria-label="消息分类">
        {(Object.keys(tabs) as NoticeFilter[])
          .filter((f) => f !== 'admin' || admin)
          .map((f) => (
            <Button
              type="text"
              rootClassName="uiAction"
              key={f}
              aria-pressed={filter === f}
              onClick={() => setFilter(f)}
            >
              {tabs[f]}
            </Button>
          ))}
      </nav>
      <Feed
        key={filter + inbox.revision}
        {...props}
        filter={filter}
        drafts={drafts}
        setDrafts={setDrafts}
      />
      {onClose && (
        <Button
          type="text"
          rootClassName="uiAction"
          className="inboxAll"
          onClick={() => onNavigate({ name: 'notifications' })}
        >
          查看全部消息 <ArrowRightOutlined />
        </Button>
      )}
    </div>
  )
  return onClose ? (
    <SiteDialog label="消息中心" className="inboxDialog" onCancel={onClose} maskClosable>
      {panel}
    </SiteDialog>
  ) : (
    <main className="inboxPage">{panel}</main>
  )
}

type FeedProps = Props & {
  filter: NoticeFilter
  drafts: Record<string, string>
  setDrafts: Dispatch<SetStateAction<Record<string, string>>>
}
function Feed({ filter, onNavigate, onClose, inbox, drafts, setDrafts }: FeedProps) {
  const preview = !!onClose
  const [items, setItems] = useState<Notice[]>([])
  const [more, setMore] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(false)
  const [selected, setSelected] = useState<string>()
  const [request, setRequest] = useState<{ before?: string }>({})
  const [feedback, setFeedback] = useState<{ id: string; text: string }>()
  const [sending, setSending] = useState(false)
  const [busy, setBusy] = useState(false)
  const guestbook = useSettingsStore((s) => s.enableGuestbook)
  const body = useRef<HTMLDivElement>(null)
  useEffect(() => {
    let active = true
    fetchNotifications(filter, preview, request.before)
      .then(
        (result) => {
          if (!active) return
          setItems((old) => (request.before ? [...old, ...result.items] : result.items))
          setMore(result.more)
        },
        () => {
          if (active) setError(true)
        },
      )
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [filter, preview, request])
  function load(before?: string) {
    setError(false)
    setLoading(true)
    setRequest({ before })
  }
  const visible = filter === 'unread' ? items.filter((n) => n.unread) : items
  const item = items.find((n) => n.id === selected) ?? (!preview ? visible[0] : undefined)
  async function choose(n: Notice) {
    if (busy) return
    setSelected(n.id)
    if (
      preview ||
      body.current?.closest('.islandBook') ||
      window.matchMedia('(max-width:850px)').matches
    ) {
      requestAnimationFrame(() => {
        const section = body.current
        if (!section) return
        section.querySelector<HTMLButtonElement>('.inboxBack')?.focus({ preventScroll: true })
        if (preview) section.closest('[data-site-dialog]')?.scrollTo({ top: 0 })
        else section.scrollIntoView({ block: 'start' })
      })
    }
    if (!n.unread) return
    setBusy(true)
    if (await inbox.read(n.id))
      setItems((old) => old.map((row) => (row.id === n.id ? { ...row, unread: false } : row)))
    setBusy(false)
  }
  async function reply(n: Notice) {
    const text = drafts[n.id]?.trim()
    if (sending || !text) return
    setFeedback(undefined)
    setSending(true)
    try {
      const { data } = await createArticleComment(n.articleId, {
        parentId: n.parentId || n.commentId,
        replyToId: n.commentId,
        content: n.parentId ? '@' + n.actor + ' ' + text : text,
      })
      if (data.code !== 200) {
        setFeedback({ id: n.id, text: data.message || '回复失败，请重试' })
        return
      }
      setDrafts((old) => ({ ...old, [n.id]: '' }))
      if (preview) setFeedback({ id: n.id, text: '回复已发送' })
      else message.success('回复已发送')
      if (n.unread) void choose(n)
    } catch {
      setFeedback({ id: n.id, text: '回复失败，已保留输入，请重试' })
    } finally {
      setSending(false)
    }
  }
  return (
    <div ref={body} className="inboxBody" data-selected={!!selected}>
      <div className="inboxList">
        {visible.map((n) => (
          <Button
            type="text"
            rootClassName="uiAction"
            className="inboxRow"
            key={n.id}
            aria-current={n.id === item?.id || undefined}
            onClick={() => void choose(n)}
          >
            {n.unread && <i aria-label="未读" />}
            {face(n)}
            <span className="inboxCopy">
              {dateLabel(n.createdAt)}
              <span>
                <b>{sender(n)}</b> {labels[n.kind]}
              </span>
              {n.content && <span>{n.content}</span>}
              {n.title && <small>《{n.title}》</small>}
            </span>
            {preview && n.articleId && (
              <img className="inboxThumb" src={n.cover || noteCover(n.articleId)} alt="" />
            )}
          </Button>
        ))}
        {loading ? (
          <p role="status">正在加载消息…</p>
        ) : error ? (
          <Button
            type="text"
            rootClassName="uiAction"
            className="inboxAll"
            onClick={() => load(request.before)}
          >
            加载失败，点击重试
          </Button>
        ) : more && !preview ? (
          <Button
            type="text"
            rootClassName="uiAction"
            className="inboxAll"
            onClick={() => load(items.at(-1)?.id)}
          >
            加载更多
          </Button>
        ) : !visible.length ? (
          <p role="status">{filter === 'unread' ? '没有未读消息' : '暂无消息'}</p>
        ) : null}
      </div>
      {item && (
        <section className="inboxDetail" aria-label="消息详情">
          <Button
            type="text"
            rootClassName="uiAction"
            className="inboxBack"
            onClick={() => setSelected(undefined)}
          >
            <LeftOutlined /> 返回列表
          </Button>
          <div className="inboxBy">
            {face(item)}
            <div>
              <b>{sender(item)}</b> {labels[item.kind]}
              <br />
              {dateLabel(item.createdAt)}
            </div>
            {item.unread && (
              <Button
                type="text"
                rootClassName="uiAction"
                disabled={busy}
                onClick={() => void choose(item)}
              >
                标为已读
              </Button>
            )}
          </div>
          {item.content && <p>{item.content}</p>}
          {item.quote && (
            <blockquote>
              我的评论
              <br />
              {item.quote}
            </blockquote>
          )}
          {item.title && (
            <Button
              type="text"
              rootClassName="uiAction"
              className="inboxSource"
              disabled={!item.articleId}
              onClick={() => onNavigate({ name: 'article', params: { id: item.articleId } })}
            >
              {item.articleId && <img src={item.cover || noteCover(item.articleId)} alt="" />}
              <span>
                <small>{item.articleId ? '查看文章' : '文章暂未公开'}</small>
                <br />
                {item.title}
              </span>
            </Button>
          )}
          {item.kind === 'guest' && guestbook && (
            <Button
              type="text"
              rootClassName="uiAction"
              className="inboxAll"
              onClick={() => onNavigate({ name: 'guestbook' })}
            >
              查看留言板 <ArrowRightOutlined />
            </Button>
          )}
          {item.articleId && (item.kind === 'comment' || item.kind === 'reply') && (
            <Form
              onFinish={() => {
                void reply(item)
              }}
            >
              <Input.TextArea
                variant="borderless"
                rows={3}
                readOnly={sending}
                aria-label={'回复给' + item.actor}
                placeholder={'回复 ' + item.actor + '…'}
                value={drafts[item.id] || ''}
                onChange={(e) => setDrafts({ ...drafts, [item.id]: e.target.value })}
              />
              {feedback?.id === item.id && (
                <div className="inboxFeedback" role="status">
                  {feedback.text}
                </div>
              )}
              <Button
                type="text"
                rootClassName="uiAction"
                htmlType="submit"
                disabled={sending || !drafts[item.id]?.trim()}
              >
                {sending ? '发送中…' : '发送回复'}
              </Button>
            </Form>
          )}
        </section>
      )}
    </div>
  )
}
