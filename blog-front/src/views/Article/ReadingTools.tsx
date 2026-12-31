import { Button } from 'antd'
import ReaderMarks from './ReaderMarks'
import FolderDialog from '../User/FolderDialog'
import { useContext, useEffect, useRef, useState, type RefObject } from 'react'
import { ClockCircleOutlined, CheckOutlined } from '@ant-design/icons'
import { demoReading, type ArticleState } from '../../api/reading'
import { useUserStore } from '../../stores/userStore'
import type { ArticleDetail } from '../../types/api'
import { JournalContext } from '../Drive/journalState'
import { readingLayout } from './readingAnchor'
import { trackReading, type ReaderStatus } from './trackReading'
import './reading-tools.css'

export default function ReadingTools({
  article,
  body,
  bar,
  initial,
  login,
}: {
  initial?: Promise<ArticleState | null>
  article: ArticleDetail
  body: RefObject<HTMLDivElement>
  bar: RefObject<HTMLDivElement>
  login: () => void
}) {
  const account = useUserStore((s) => s.userInfo?.id) ?? (demoReading ? 'passenger' : null)
  const backward = !!useContext(JournalContext)?.backward
  const tracker = useRef<ReturnType<typeof trackReading>>()
  const [{ state, problem, hint }, report] = useState<ReaderStatus>({})
  const [organize, setOrganize] = useState(false)
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  const { title, content, id, cover, category, status } = article
  const favorite = useRef(article.isFavorited)
  favorite.current = article.isFavorited
  const sessionToken = useUserStore((s) => s.token)
  const owner = status && status !== 'approved' ? null : account
  useEffect(() => {
    if (!body.current || !bar.current) return
    report({})
    const layout = readingLayout(body.current, title, content)
    const control = trackReading(
      layout,
      bar.current,
      owner,
      {
        id,
        title,
        cover,
        category,
        get isFavorited() {
          return favorite.current
        },
      },
      backward,
      report,
      initial,
    )
    tracker.current = control
    control.observe(body.current)
    return control.close
  }, [body, bar, initial, sessionToken, owner, title, content, id, cover, category, backward])
  async function change(action: 'later' | 'enable') {
    if (!owner) return login()
    setBusy(true)
    setFailed(false)
    try {
      await tracker.current?.change(action)
    } catch {
      setFailed(true)
      void tracker.current?.refresh()
    } finally {
      setBusy(false)
    }
  }
  if (status && status !== 'approved') return null
  return (
    <>
      {owner && article.isFavorited && organize && (
        <FolderDialog article={article} close={() => setOrganize(false)} />
      )}
      <div className="readingTools" role="group" aria-label="阅读工具">
        <Button
          type="text"
          rootClassName="uiAction"
          disabled={busy || (!!owner && !state)}
          aria-pressed={!!state?.later}
          onClick={() => change('later')}
        >
          {state?.later ? <CheckOutlined /> : <ClockCircleOutlined />}
          {state?.later ? '已加入稍后再读' : '稍后再读'}
        </Button>
        {!owner && (
          <Button type="text" rootClassName="uiAction" onClick={login}>
            登录使用书签与笔记
          </Button>
        )}
        {owner && (
          <ReaderMarks
            key={owner + '-' + id}
            article={article}
            body={body}
            onJump={() => tracker.current?.explicitTarget()}
          />
        )}
        {owner && article.isFavorited && (
          <Button type="text" rootClassName="uiAction" onClick={() => setOrganize(true)}>
            整理收藏
          </Button>
        )}
        {state?.mode === 'unset' && (
          <>
            <span>进度仅本页有效，刷新后清空</span>
            <Button
              type="text"
              rootClassName="uiAction"
              disabled={busy}
              onClick={() => change('enable')}
            >
              {demoReading ? '演示开启同步' : '开启跨设备阅读记录'}
            </Button>
          </>
        )}
        {state?.mode === 'paused' && <span>记录已暂停</span>}
        {failed && <span role="alert">操作失败，请重试</span>}
        {problem === 'conflict' ? (
          <>
            <span>其他设备已更新进度</span>
            <Button
              type="text"
              rootClassName="uiAction"
              onClick={() => tracker.current?.resolve(false)}
            >
              跳到同步位置
            </Button>
            <Button
              type="text"
              rootClassName="uiAction"
              onClick={() => tracker.current?.resolve(true)}
            >
              使用本机位置
            </Button>
          </>
        ) : problem === 'retrying' ? (
          <span role="status">尚未同步 · 正在重试…</span>
        ) : problem ? (
          <Button type="text" rootClassName="uiAction" onClick={() => tracker.current?.refresh()}>
            {problem === 'load' ? '读取失败' : '尚未同步'} · 重试
          </Button>
        ) : (
          hint && (
            <>
              <span role="status">
                {hint === 'nearby'
                  ? '文章有更新，已定位到附近'
                  : hint === 'restored'
                    ? '已回到上次位置'
                    : ''}
              </span>
              <Button type="text" rootClassName="uiAction" onClick={() => tracker.current?.jump()}>
                {hint === 'offer' ? '回到上次位置' : '从头读'}
              </Button>
            </>
          )
        )}
        {!problem &&
          state?.mode === 'enabled' &&
          state.later &&
          state.progress?.percent === 100 && (
            <Button
              type="text"
              rootClassName="uiAction"
              disabled={busy}
              onClick={() => change('later')}
            >
              读完了，移出待读
            </Button>
          )}
      </div>
    </>
  )
}
