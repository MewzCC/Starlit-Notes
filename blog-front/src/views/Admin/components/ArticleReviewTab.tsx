import { Button, Input, Typography } from 'antd'
import { useState } from 'react'
import {
  CheckOutlined,
  EyeOutlined,
  LeftOutlined,
  RightOutlined,
  ReloadOutlined,
  SearchOutlined,
} from '@ant-design/icons'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { approveAdminArticle, getAdminArticles, rejectAdminArticle } from '../../../api/site'
import type { AdminArticleReviewItem as Submission, ArticleStatus } from '../../../types/api'
import { noteCover } from '../../../utils/noteCover'
import { message } from '../../../components/Message/MessageProvider'
import { DeskDialog, LoadingState } from './WorkspaceUI'
import { errorText, useResource } from './useResource'
import './article-review.css'

const states = { pending: '待审核', approved: '已通过', rejected: '已驳回', draft: '已下架' }
const filters = ['all', 'pending', 'approved', 'rejected', 'draft'] as const
const pageSize = 10
type Filter = (typeof filters)[number]
type Decision = 'approve' | 'reject'

async function loadQueue() {
  const { data } = await getAdminArticles()
  if (data.code !== 200) throw new Error(data.message)
  return data.data
}

function Badge({ status }: { status: ArticleStatus }) {
  return (
    <span className="postBadge" data-state={status}>
      {states[status]}
    </span>
  )
}
function Actions({ item, decide }: { item: Submission; decide: (action: Decision) => void }) {
  return (
    <>
      {item.status !== 'approved' && (
        <Button
          type="text"
          rootClassName="uiAction"
          className="acceptReview"
          onClick={() => decide('approve')}
        >
          通过
        </Button>
      )}
      {item.status !== 'rejected' && (
        <Button
          type="text"
          rootClassName="uiAction"
          className="rejectReview"
          onClick={() => decide('reject')}
        >
          驳回
        </Button>
      )}
    </>
  )
}

export default function ArticleReviewTab() {
  const { data: articles = [], error, loading, refresh } = useResource(loadQueue)
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<Filter>('all')
  const [page, setPage] = useState(1)
  const [preview, setPreview] = useState<Submission>()
  const [decision, setDecision] = useState<{ item: Submission; action: Decision }>()
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState('')
  const term = query.trim().toLowerCase()
  const matching = term
    ? articles.filter((a) => [a.title, a.author, a.id].some((v) => v.toLowerCase().includes(term)))
    : articles
  const counts = { all: matching.length, pending: 0, approved: 0, rejected: 0, draft: 0 }
  for (const item of matching) counts[item.status]++
  const filtered = filter === 'all' ? matching : matching.filter((a) => a.status === filter)
  const pages = Math.max(1, Math.ceil(filtered.length / pageSize))
  const current = Math.min(page, pages)
  const rows = filtered.slice((current - 1) * pageSize, current * pageSize)
  const approving = decision?.action === 'approve'
  const verb = approving ? '通过' : '驳回'
  function cancel() {
    if (busy) return
    setFailure('')
    setDecision(undefined)
  }
  async function confirm() {
    if (!decision || busy) return
    setBusy(true)
    setFailure('')
    try {
      const send = approving ? approveAdminArticle : rejectAdminArticle
      const { data } = await send(decision.item.id)
      if (data.code !== 200) throw new Error(data.message)
      setDecision(undefined)
      setPreview(undefined)
      message.success(approving ? '文章已通过审核' : '文章已驳回')
      refresh()
    } catch (e) {
      setFailure(errorText(e))
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="desk reviewDesk">
      <header className="deskHeading">
        <h2>文章审核</h2>
        <div className="deskTools">
          <label>
            <SearchOutlined aria-hidden />
            <Input
              variant="borderless"
              type="search"
              aria-label="搜索标题、作者或编号"
              placeholder="搜索标题、作者或编号"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value)
                setPage(1)
              }}
            />
          </label>
          <Button
            type="text"
            rootClassName="uiAction"
            disabled={loading}
            aria-label="刷新审核列表"
            title="刷新审核列表"
            onClick={refresh}
          >
            <ReloadOutlined spin={loading} />
          </Button>
        </div>
      </header>
      <nav className="reviewFilters" aria-label="按审核状态筛选">
        {filters.map((key) => (
          <Button
            type="text"
            rootClassName="uiAction"
            key={key}
            aria-pressed={filter === key}
            onClick={() => {
              setFilter(key)
              setPage(1)
            }}
          >
            {key === 'all' ? '全部' : states[key]}
            <span>{counts[key]}</span>
          </Button>
        ))}
      </nav>
      {error || (!articles.length && loading) ? (
        <LoadingState error={error} retry={refresh} />
      ) : (
        <section className="deskPanel reviewList" aria-label="审核列表" aria-busy={loading}>
          {rows.length ? (
            <>
              <div className="reviewColumns" aria-hidden>
                <span>文章标题</span>
                <span>作者</span>
                <span>提交时间</span>
                <span>状态</span>
                <span>操作</span>
              </div>
              {rows.map((item) => (
                <article key={item.id} className="reviewRow" aria-label={item.title}>
                  <Button
                    type="text"
                    rootClassName="uiAction"
                    className="reviewSubject"
                    onClick={() => setPreview(item)}
                    title={item.title}
                  >
                    <img src={item.cover || noteCover(item.id)} alt="" loading="lazy" />
                    <span>
                      <strong>{item.title}</strong>
                      <small title={item.id}>#{item.id}</small>
                    </span>
                  </Button>
                  <span className="reviewAuthor" title={item.author}>
                    {item.author}
                  </span>
                  <time>{item.date}</time>
                  <Badge status={item.status} />
                  <div className="reviewActions">
                    <Button type="text" rootClassName="uiAction" onClick={() => setPreview(item)}>
                      <EyeOutlined aria-hidden />
                      预览
                    </Button>
                    <Actions item={item} decide={(action) => setDecision({ item, action })} />
                  </div>
                </article>
              ))}
              <footer className="reviewPager">
                <small>共 {filtered.length} 篇</small>
                {pages > 1 && (
                  <>
                    <Button
                      type="text"
                      rootClassName="uiAction"
                      disabled={current === 1}
                      aria-label="上一页"
                      onClick={() => setPage(current - 1)}
                    >
                      <LeftOutlined />
                    </Button>
                    <span>
                      {current} / {pages}
                    </span>
                    <Button
                      type="text"
                      rootClassName="uiAction"
                      disabled={current === pages}
                      aria-label="下一页"
                      onClick={() => setPage(current + 1)}
                    >
                      <RightOutlined />
                    </Button>
                  </>
                )}
              </footer>
            </>
          ) : (
            <div className="deskEmpty">
              <p>
                {term
                  ? '没有匹配的文章'
                  : filter === 'all'
                    ? '还没有文章'
                    : '暂无' + states[filter] + '的文章'}
              </p>
              {(term || filter !== 'all') && (
                <Button
                  type="text"
                  rootClassName="uiAction"
                  onClick={() => {
                    setQuery('')
                    setFilter('all')
                    setPage(1)
                  }}
                >
                  查看全部文章
                </Button>
              )}
            </div>
          )}
        </section>
      )}
      {preview && (
        <DeskDialog title="文章预览" close={() => setPreview(undefined)}>
          <div className="reviewBody">
            <h2>{preview.title}</h2>
            <div className="reviewByline">
              {preview.author} · {preview.date} · #{preview.id} <Badge status={preview.status} />
            </div>
            <ReactMarkdown
              remarkPlugins={[remarkGfm]}
              components={{
                a: (props) => (
                  <Typography.Link href={props.href} target="_blank" rel="noopener noreferrer">
                    {props.children}
                  </Typography.Link>
                ),
              }}
            >
              {preview.content}
            </ReactMarkdown>
          </div>
          <footer>
            <Actions item={preview} decide={(action) => setDecision({ item: preview, action })} />
          </footer>
        </DeskDialog>
      )}
      {decision && (
        <DeskDialog title={approving ? '通过审核' : '驳回文章'} close={cancel}>
          <p>
            确定{verb}《{decision.item.title}》吗？
            {approving
              ? '通过后所有访客均可阅读。'
              : decision.item.status === 'approved'
                ? '驳回后文章将停止公开展示。'
                : ''}
          </p>
          {failure && <p role="alert">{failure}</p>}
          <footer>
            <Button type="text" rootClassName="uiAction" disabled={busy} onClick={cancel}>
              取消
            </Button>
            <Button
              type="text"
              rootClassName="uiAction"
              disabled={busy}
              className="deskPrimary"
              onClick={confirm}
            >
              {busy ? (
                <ReloadOutlined spin aria-hidden />
              ) : approving ? (
                <CheckOutlined aria-hidden />
              ) : null}
              确认{verb}
            </Button>
          </footer>
        </DeskDialog>
      )}
    </div>
  )
}
