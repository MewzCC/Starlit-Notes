import { Button, Input, Select } from 'antd'
import { useCallback, useEffect, useState } from 'react'
import {
  PushpinFilled,
  DeleteOutlined,
  EditOutlined,
  SearchOutlined,
  LeftOutlined,
  RightOutlined,
} from '@ant-design/icons'
import { changePost, getPosts } from '../../../api/workspace'
import type { ArticleSummary } from '../../../types/api'
import { noteCover } from '../../../utils/noteCover'
import { DeskDialog, LoadingState } from './WorkspaceUI'
import { errorText, useResource } from './useResource'

const statuses = { approved: '已发布', draft: '已下架', pending: '待审核', rejected: '已驳回' }
const hints = {
  pin: '将在经典博客首页和海岛书架顶部展示，并替换当前置顶文章。',
  unpin: '文章将回到原来的发布时间位置。',
  unpublish: '访客将无法阅读，置顶也会取消。',
  approve: '发布后所有访客均可阅读。',
  delete: '评论和互动数据也会永久删除。',
}
const verbs = { pin: '置顶', unpin: '取消置顶', delete: '删除', unpublish: '下架', approve: '发布' }
const pageSize = 10
export default function PostManager({
  onWrite,
  onRead,
}: {
  onWrite: (id?: string) => void
  onRead: (id: string) => void
}) {
  const [query, setQuery] = useState('')
  const [keyword, setKeyword] = useState('')
  const [page, setPage] = useState(1)
  const [status, setStatus] = useState('')
  const [action, setAction] = useState<{ post: ArticleSummary; type: keyof typeof verbs }>()
  const [busy, setBusy] = useState(false)
  const [issue, setIssue] = useState('')
  useEffect(() => {
    const t = setTimeout(() => {
      setKeyword(query.trim())
      setPage(1)
    }, 250)
    return () => clearTimeout(t)
  }, [query])
  const load = useCallback(
    () => getPosts({ page, pageSize, status, keyword }),
    [page, status, keyword],
  )
  const { data, error, loading, refresh } = useResource(load)
  async function apply() {
    if (!action || busy) return
    setBusy(true)
    try {
      await changePost(action.post.id, action.type)
      setAction(undefined)
      if (action.type === 'pin' && page > 1) setPage(1)
      else if (page > 1 && data?.list.length === 1 && (status || action.type === 'delete'))
        setPage(page - 1)
      else refresh()
    } catch (err) {
      setIssue(errorText(err))
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="desk">
      <header className="deskHeading">
        <div>
          <h2>文章管理</h2>
          <p>共 {data?.total ?? '—'} 篇文章</p>
        </div>
        <Button
          type="text"
          rootClassName="uiAction"
          className="deskPrimary"
          onClick={() => onWrite()}
        >
          <EditOutlined />
          写文章
        </Button>
      </header>
      <div className="deskTools">
        <label>
          <SearchOutlined />
          <Input
            variant="borderless"
            type="search"
            placeholder="搜索标题、摘要或正文"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
        <Select
          className="uiSelect"
          aria-label="发布状态"
          value={status}
          onChange={(value: string) => {
            setStatus(value)
            setPage(1)
          }}
          options={[
            { value: '', label: '全部状态' },
            ...Object.entries(statuses).map(([value, label]) => ({ value, label })),
          ]}
        />
      </div>
      {loading || !data || error ? (
        <LoadingState error={error} retry={refresh} />
      ) : !data.list.length ? (
        <div className="deskEmpty">
          {keyword || status ? '没有符合条件的文章' : '还没有文章，点击「写文章」开始创作'}
        </div>
      ) : (
        <section className="deskPanel deskPosts">
          {data.list.map((post) => {
            const state = post.status || 'approved'
            const toggle = state === 'approved' ? 'unpublish' : 'approve'
            return (
              <article key={post.id}>
                <img src={post.cover || noteCover(post.id)} alt="" />
                <div className="postInfo">
                  <Button
                    type="text"
                    rootClassName="uiAction"
                    onClick={() => (state === 'approved' ? onRead(post.id) : onWrite(post.id))}
                  >
                    {post.title}
                  </Button>
                  <small>
                    {post.pinned && (
                      <strong className="postPin">
                        <PushpinFilled /> 已置顶 ·{' '}
                      </strong>
                    )}
                    {post.category} · {post.publishDate.slice(0, 10)} ·{' '}
                    {post.views.toLocaleString()} 阅读
                  </small>
                </div>
                <span className="postBadge" data-state={state}>
                  {statuses[state]}
                </span>
                <div className="postButtons">
                  {state === 'approved' && (
                    <Button
                      type="text"
                      rootClassName="uiAction"
                      onClick={() => setAction({ post, type: post.pinned ? 'unpin' : 'pin' })}
                    >
                      {post.pinned ? '取消置顶' : '置顶'}
                    </Button>
                  )}
                  <Button type="text" rootClassName="uiAction" onClick={() => onWrite(post.id)}>
                    编辑
                  </Button>
                  <Button
                    type="text"
                    rootClassName="uiAction"
                    onClick={() => setAction({ post, type: toggle })}
                  >
                    {verbs[toggle]}
                  </Button>
                  <Button
                    type="text"
                    rootClassName="uiAction"
                    onClick={() => setAction({ post, type: 'delete' })}
                    aria-label={'删除 ' + post.title}
                  >
                    <DeleteOutlined />
                  </Button>
                </div>
              </article>
            )
          })}
          {data.total > pageSize && (
            <footer>
              <Button
                type="text"
                rootClassName="uiAction"
                aria-label="上一页"
                disabled={page === 1}
                onClick={() => setPage(page - 1)}
              >
                <LeftOutlined />
              </Button>
              {page} / {Math.ceil(data.total / pageSize)}
              <Button
                type="text"
                rootClassName="uiAction"
                aria-label="下一页"
                disabled={page * pageSize >= data.total}
                onClick={() => setPage(page + 1)}
              >
                <RightOutlined />
              </Button>
            </footer>
          )}
        </section>
      )}
      {action && (
        <DeskDialog
          title={verbs[action.type] + '文章'}
          close={() => {
            if (!busy) {
              setAction(undefined)
              setIssue('')
            }
          }}
        >
          <p>
            确定{verbs[action.type]}《{action.post.title}》吗？
            {hints[action.type]}
          </p>
          {issue && <p role="alert">{issue}</p>}
          <footer>
            <Button
              type="text"
              rootClassName="uiAction"
              disabled={busy}
              onClick={() => {
                setAction(undefined)
                setIssue('')
              }}
            >
              取消
            </Button>
            <Button
              type="text"
              rootClassName="uiAction"
              className="deskPrimary"
              disabled={busy}
              onClick={apply}
            >
              确认{verbs[action.type]}
            </Button>
          </footer>
        </DeskDialog>
      )}
    </div>
  )
}
