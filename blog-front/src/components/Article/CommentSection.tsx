import { Avatar, Button, Form, Input, Popconfirm } from 'antd'
import { useState } from 'react'
import {
  LikeOutlined,
  LikeFilled,
  MessageOutlined,
  DeleteOutlined,
  WarningOutlined,
} from '@ant-design/icons'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import rehypeHighlight from 'rehype-highlight'
import type { Comment } from '../../types/api'
import { useUserStore } from '../../stores/userStore'
import './comment-section.css'

interface CommentSectionProps {
  comments: Comment[]
  onAddComment: (content: string, parentId?: string, replyToId?: string) => Promise<boolean>
  onLikeComment: (commentId: string) => Promise<unknown>
  onDeleteComment: (commentId: string) => Promise<unknown>
  onReportComment: (commentId: string) => Promise<unknown>
}

type FormProps = {
  submit: (content: string) => Promise<boolean>
  close?: () => void
  replyName?: string
}

function Composer({ submit, close, replyName }: FormProps) {
  const [draft, setDraft] = useState('')
  const [sending, setSending] = useState(false)
  const send = async () => {
    if (!draft.trim() || sending) return
    setSending(true)
    try {
      if (await submit(draft.trim())) {
        setDraft('')
        close?.()
      }
    } catch {
      // Preserve the draft on network failure. The interceptor handles the message.
    } finally {
      setSending(false)
    }
  }

  return (
    <Form className="commentInput" onFinish={send}>
      <Input.TextArea
        variant="borderless"
        rows={replyName ? 2 : 3}
        aria-label={replyName ? '回复给' + replyName : '评论内容'}
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        readOnly={sending}
        placeholder={replyName ? '回复 @' + replyName : '分享你的想法…'}
      />
      <div>
        {close && (
          <Button
            type="text"
            rootClassName="uiAction"
            className="journalChip"
            onClick={close}
            disabled={sending}
          >
            取消
          </Button>
        )}
        <Button
          type="text"
          rootClassName="uiAction"
          htmlType="submit"
          className="journalAction"
          disabled={!draft.trim() || sending}
        >
          {sending ? '发送中…' : replyName ? '发送回复' : '发表评论'}
        </Button>
      </div>
    </Form>
  )
}

export default function CommentSection({
  comments,
  onAddComment,
  onLikeComment,
  onDeleteComment,
  onReportComment,
}: CommentSectionProps) {
  const [replyTo, setReplyTo] = useState<string | null>(null)
  const [pending, setPending] = useState<string | null>(null)
  const viewer = useUserStore((s) => s.userInfo)
  const run = async (fn: (id: string) => Promise<unknown>, id: string) => {
    if (pending) return
    setPending(id)
    try {
      await fn(id)
    } catch {
      /* The request interceptor has displayed the error. */
    } finally {
      setPending(null)
    }
  }
  const row = (item: Comment, parentId?: string) => {
    const { id, user, likes, createdAt, content, replies } = item
    const canDelete =
      viewer?.roles?.includes('admin') ||
      viewer?.id === user.id ||
      (import.meta.env.DEV && import.meta.env.MODE === 'demo' && user.id === 'passenger')
    const replying = replyTo === id
    return (
      <article key={id} className="commentItem">
        <Avatar size={parentId ? 32 : 42} src={user.avatar || undefined}>
          {user.name.slice(0, 1)}
        </Avatar>
        <div className="commentBody">
          <header>
            <strong>{user.name}</strong>
            <time>{createdAt}</time>
          </header>
          <div className="journalMarkdown">
            <ReactMarkdown remarkPlugins={[remarkGfm]} rehypePlugins={[rehypeHighlight]}>
              {content}
            </ReactMarkdown>
          </div>
          <div className="commentActions">
            <Button
              type="text"
              rootClassName="uiAction"
              aria-label={'点赞评论，已有' + likes + '赞'}
              aria-pressed={!!item.isLiked}
              disabled={!!pending}
              onClick={() => run(onLikeComment, id)}
            >
              {item.isLiked ? <LikeFilled /> : <LikeOutlined />}
              {likes || 0}
            </Button>
            <Button
              type="text"
              rootClassName="uiAction"
              aria-expanded={replying}
              onClick={() => setReplyTo(replying ? null : id)}
            >
              <MessageOutlined />
              回复
            </Button>
            {canDelete ? (
              <Popconfirm
                title="确定删除这条评论吗？"
                okText="删除"
                cancelText="取消"
                onConfirm={() => run(onDeleteComment, id)}
              >
                <Button type="text" rootClassName="uiAction" disabled={!!pending}>
                  <DeleteOutlined />
                  删除
                </Button>
              </Popconfirm>
            ) : (
              <Popconfirm
                title="要举报这条评论吗？"
                okText="举报"
                cancelText="取消"
                onConfirm={() => run(onReportComment, id)}
              >
                <Button
                  type="text"
                  rootClassName="uiAction"
                  disabled={!!pending || item.isReported}
                >
                  <WarningOutlined />
                  {item.isReported ? '已举报' : '举报'}
                </Button>
              </Popconfirm>
            )}
          </div>
          {replying && (
            <Composer
              replyName={user.name}
              close={() => setReplyTo(null)}
              submit={(value) =>
                onAddComment(
                  parentId ? '@' + user.name + ' ' + value : value,
                  parentId || id,
                  parentId ? id : undefined,
                )
              }
            />
          )}
          {replies?.map((reply) => row(reply, parentId || id))}
        </div>
      </article>
    )
  }
  return (
    <section className="commentSection" aria-label="评论区">
      <h2>
        评论区 <span>{comments.reduce((total, c) => total + 1 + (c.replies?.length || 0), 0)}</span>
      </h2>
      <Composer submit={onAddComment} />
      {comments.map((c) => row(c))}
    </section>
  )
}
