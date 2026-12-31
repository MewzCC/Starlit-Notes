import { Button, Progress } from 'antd'
import { useEffect, useRef, useState } from 'react'
import { ReloadOutlined } from '@ant-design/icons'
import { loadKnowledgeMemory, type KnowledgeMemory } from '../../../api/knowledge'
import { errorText } from './useResource'

function memorySize(bytes: number) {
  if (bytes < 1024) return bytes + ' B'
  if (bytes < 1048576) return +(bytes / 1024).toFixed(1) + ' KiB'
  return +(bytes / 1048576).toFixed(2) + ' MiB'
}

export default function KnowledgeMemoryPanel({
  initial,
  adjust,
}: {
  initial: KnowledgeMemory
  adjust: () => void
}) {
  const [m, setMemory] = useState(initial)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const request = useRef<AbortController>()
  async function sample() {
    if (request.current) return
    const controller = new AbortController()
    request.current = controller
    setLoading(true)
    try {
      const result = await loadKnowledgeMemory(controller.signal)
      if (!controller.signal.aborted) {
        setMemory(result)
        setError('')
      }
    } catch (e) {
      if (!controller.signal.aborted) setError(errorText(e))
    } finally {
      if (!controller.signal.aborted) {
        request.current = undefined
        setLoading(false)
      }
    }
  }
  useEffect(() => {
    function visible() {
      if (!document.hidden) void sample()
    }
    const timer = setInterval(visible, 30000)
    document.addEventListener('visibilitychange', visible)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', visible)
      request.current?.abort()
      request.current = undefined
    }
  }, [])
  const ratio = m.limitBytes ? (m.cacheBytes / m.limitBytes) * 100 : 0
  const usage = ratio > 0 && ratio < 0.1 ? '<0.1%' : +ratio.toFixed(1) + '%'
  return (
    <section aria-label="知识库内存监控" className="deskPanel kbMemory">
      <header>
        <h3>内存监控</h3>
        <div>
          <small>
            {import.meta.env.DEV && import.meta.env.MODE === 'demo' ? '演示数据 · ' : ''}
            {new Date(m.sampled).toLocaleTimeString()} 更新
          </small>
          <Button
            type="text"
            rootClassName="uiAction"
            disabled={loading}
            aria-label="刷新内存监控"
            title="每 30 秒自动更新，可手动刷新"
            onClick={() => void sample()}
          >
            <ReloadOutlined spin={loading} />
          </Button>
        </div>
      </header>
      {error && <p role="alert">刷新失败，保留上次数据。{error}</p>}
      <div className="kbMemoryGrid">
        <div className="kbUsage">
          <div>
            <span>索引缓存</span>
            <Button type="text" rootClassName="uiAction" onClick={adjust}>
              调整上限
            </Button>
          </div>
          <div>
            <strong>
              {memorySize(m.cacheBytes)}
              <small>{m.limitBytes > 0 ? ' / ' + memorySize(m.limitBytes) : ''}</small>
            </strong>
            <small>{m.limitBytes ? usage : '已关闭'}</small>
          </div>
          <Progress
            showInfo={false}
            size="small"
            strokeColor="var(--accent)"
            aria-label="缓存容量使用率"
            percent={ratio}
          />
          <small>
            {m.cachedDocs} 份已缓存 · {m.coldDocs} 份按需读取
          </small>
        </div>
        <div>
          <span>索引占用（估算）</span>
          <strong>{memorySize(m.cacheBytes + m.directoryBytes)}</strong>
          <small>含目录 {memorySize(m.directoryBytes)}</small>
        </div>
        <div>
          <span>Go 堆内存</span>
          <strong>{memorySize(m.heapBytes)}</strong>
          <small>含索引与临时对象</small>
        </div>
        <div>
          <span>{m.rssBytes ? '服务进程内存' : 'Go 运行时内存'}</span>
          <strong>{memorySize(m.rssBytes ?? m.runtimeBytes)}</strong>
          <small>{m.rssBytes ? '当前进程 RSS' : '估算值，系统未提供 RSS'}</small>
        </div>
      </div>
      {m.coldDocs > 0 && (
        <p className="kbNotice">
          {m.limitBytes ? '部分文档未缓存' : '缓存已关闭'}，检索时会按需读取。全量缓存约需{' '}
          {memorySize(m.fullBytes)}。本次同步后，检索已从数据库读取正文 {m.bodyReads} 次。
        </p>
      )}
    </section>
  )
}
