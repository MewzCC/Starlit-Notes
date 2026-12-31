import { Avatar, Button, Form, Input } from 'antd'
import { useState, useEffect } from 'react'
import { useJournalState } from '../Drive/journalState'
import { LockOutlined, SendOutlined, MailOutlined, ReadOutlined } from '@ant-design/icons'
import IslandHeader from '../../components/Layout/IslandHeader'
import { message } from '../../components/Message/MessageProvider'
import { getGuestbookMessages, postGuestbookMessage } from '../../api/guestbook'
import type { GuestbookMessage } from '../../types/api'
import { useSettingsStore } from '../../stores/settingsStore'
import './guestbook-page.css'

export default function GuestbookPage() {
  const [comments, setComments] = useState<GuestbookMessage[]>([])
  const [loading, setLoading] = useState(true)
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [inputValue, setInputValue] = useJournalState('letterDraft', '')
  const [submitting, setSubmitting] = useState(false)
  const { enableGuestbook, presentation } = useSettingsStore()
  const island = presentation === 'island'
  const [opened, setOpened] = useJournalState('envelope', '')
  const [posted, setPosted] = useState(false)

  useEffect(() => {
    let active = true
    const fetchComments = async () => {
      setLoading(true)
      try {
        const { data } = await getGuestbookMessages(true)
        if (!active) return
        if (data.code !== 200) throw new Error(data.message)
        setFailed(false)
        setComments(data.data)
      } catch {
        if (active) setFailed(true)
      } finally {
        if (active) setLoading(false)
      }
    }
    void fetchComments()
    return () => {
      active = false
    }
  }, [attempt])

  const handleSubmit = async () => {
    if (!inputValue.trim() || submitting || loading) return
    try {
      setSubmitting(true)
      const { data } = await postGuestbookMessage(inputValue.trim())
      if (data.code === 200) {
        if (data.data) {
          setComments((previous) => [data.data, ...previous])
          setOpened(data.data.id)
        }
        setPosted(true)
        setInputValue('')
        message.success(island ? '明信片已投递' : '已发表留言')
      } else {
        message.error(data.message || '留言失败，请再试一次')
      }
    } catch {
      // The request interceptor reports the error. Keep the unsent draft.
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <main className="journalMain guestbookRoot">
      <IslandHeader
        station="guestbook"
        label="POST OFFICE · 海边邮局"
        title={island ? '海边邮局' : '留言板'}
      >
        <p>
          {island
            ? '写一张明信片给我，或拆开一封路过小岛的来信。'
            : '聊聊最近读到的文章，或是今天遇到的小事。'}
        </p>
      </IslandHeader>

      {enableGuestbook ? (
        <Form className="letterForm" onFinish={handleSubmit} data-posted={posted}>
          {!island && (
            <div className="postcardView" aria-hidden="true">
              <span>Starlit Notes</span>
            </div>
          )}
          {!island && (
            <span className="postmark" aria-hidden="true">
              {posted ? '已寄出' : '星夜随笔'}
            </span>
          )}
          <label htmlFor="letterContent">{island ? '致星夜随笔' : '写一张明信片'}</label>
          {island && (
            <span className="mailStamp" aria-hidden="true" data-sent={posted}>
              <MailOutlined />
              {posted ? '已投递' : 'AIR MAIL'}
            </span>
          )}
          <Input.TextArea
            variant="borderless"
            id="letterContent"
            rows={3}
            readOnly={submitting}
            value={inputValue}
            onChange={(e) => {
              setInputValue(e.target.value)
              setPosted(false)
            }}
            placeholder={island ? '今天在岛上遇见了什么？' : '想说点什么？'}
          />
          <div>
            <span className="journalSub">
              {import.meta.env.DEV && import.meta.env.MODE === 'demo'
                ? '本地演示，刷新后留言重置'
                : '留言将在审核后公开'}
            </span>
            <Button
              type="text"
              rootClassName="uiAction"
              htmlType="submit"
              className="journalAction"
              disabled={!inputValue.trim() || submitting || loading}
            >
              <SendOutlined aria-hidden="true" />
              {submitting ? '投递中…' : '发表留言'}
            </Button>
          </div>
        </Form>
      ) : (
        <p className="journalStatus">
          <LockOutlined /> 留言板已关闭
        </p>
      )}

      <section className="letters" aria-label="收到的明信片">
        <h2>
          {island ? '星夜信箱' : '最新留言'} <span>{comments.length}</span>
        </h2>
        {loading ? (
          <div role="status" className="journalStatus">
            正在收取来信…
          </div>
        ) : failed ? (
          <div role="alert" className="journalStatus">
            <p>暂时无法读取来信。</p>
            <Button
              type="text"
              rootClassName="uiAction"
              className="journalChip"
              onClick={() => setAttempt((n) => n + 1)}
            >
              重新加载
            </Button>
          </div>
        ) : (
          !comments.length && <div className="journalStatus">还没有来信。</div>
        )}
        {comments.map(({ id, user, content, createdAt }) =>
          island ? (
            <article key={id} className="mailEnvelope">
              <Button
                type="text"
                rootClassName="uiAction"
                aria-expanded={id === opened}
                aria-label={(id === opened ? '合起' : '拆开') + user.name + '的来信'}
                onClick={() => setOpened(id === opened ? '' : id)}
              >
                {id === opened ? <ReadOutlined /> : <MailOutlined />}
                <strong>{user.name}</strong>
                <time>{createdAt}</time>
                <span>{id === opened ? '收起' : '拆信'}</span>
              </Button>
              {id === opened && <p>{content}</p>}
            </article>
          ) : (
            <article key={id} className="letterRow" data-new={posted && opened === id}>
              <Avatar src={user.avatar || undefined} size={44}>
                {user.name.slice(0, 1)}
              </Avatar>
              <div>
                <header>
                  <strong>{user.name}</strong>
                  <time>{createdAt}</time>
                </header>
                <p>{content}</p>
              </div>
            </article>
          ),
        )}
      </section>
    </main>
  )
}
