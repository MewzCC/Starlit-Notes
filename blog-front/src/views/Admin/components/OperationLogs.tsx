import { useCallback, useEffect, useRef, useState } from 'react'
import { CloseCircleOutlined, ReloadOutlined, SearchOutlined } from '@ant-design/icons'
import { Pagination } from 'antd'
import zhCN from 'antd/locale/zh_CN'
import { getLogs, type OperationLog } from '../../../api/workspace'
import { DeskDialog, LoadingState } from './WorkspaceUI'
import { useResource } from './useResource'

const pageSize = 20
function ipLabel(row: OperationLog) {
  const info = row.estimate
  if (!info || info.location === '未知') return row.location
  return [info.location, info.provider, info.alternative && '各库结果不同'].filter(Boolean).join(' · ')
}
const formatTime = (value: string) => new Date(value).toLocaleString('zh-CN', { hour12: false })
function boundary(value: string, end = false) {
  if (!value) return undefined
  const date = new Date(value + 'T00:00:00')
  if (end) date.setDate(date.getDate() + 1)
  return date.toISOString()
}
function result(status: number) {
  return (
    <span className="postBadge" data-state={status < 400 ? 'approved' : 'failed'}>
      {status < 400 ? '成功' : '失败'} · {status}
    </span>
  )
}

export default function OperationLogs() {
  const scrollArea = useRef<HTMLDivElement>(null)
  const [query, setQuery] = useState('')
  const [filters, setFilters] = useState({
    page: 1,
    keyword: '',
    actor: '',
    result: '',
    start: '',
    end: '',
  })
  const { page, actor, result: outcome, start, end } = filters
  const [selected, select] = useState<OperationLog>()
  function change(values: Partial<typeof filters>) {
    setFilters((prev) => ({ ...prev, page: 1, ...values }))
  }
  useEffect(() => {
    const timer = setTimeout(() => {
      const keyword = query.trim()
      setFilters((prev) => (prev.keyword === keyword ? prev : { ...prev, keyword, page: 1 }))
    }, 250)
    return () => clearTimeout(timer)
  }, [query])
  const load = useCallback(
    () => getLogs({ ...filters, start: boundary(filters.start), end: boundary(filters.end, true) }),
    [filters],
  )
  const { data, loading, error, refresh } = useResource(load)
  useEffect(() => {
    scrollArea.current?.scrollTo({ top: 0 })
  }, [data])

  return (
    <div className="desk logWorkspace">
      <header className="deskHeading">
        <div>
          <h2>日志管理</h2>
          <p>按网络出口 IP 估算，使用代理时可能显示节点所在地</p>
        </div>
        <button className="deskPrimary" onClick={refresh} disabled={loading}>
          <ReloadOutlined spin={loading} />
          刷新
        </button>
      </header>
      <div className="deskTools logTools">
        <label>
          <SearchOutlined />
          <input
            type="search"
            aria-label="搜索日志"
            placeholder="搜索用户、IP 或操作内容"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
        <select
          aria-label="用户类型"
          value={actor}
          onChange={(e) => change({ actor: e.target.value })}
        >
          <option value="">全部身份</option>
          <option value="guest">游客</option>
          <option value="user">登录用户</option>
        </select>
        <select
          aria-label="操作结果"
          value={outcome}
          onChange={(e) => change({ result: e.target.value })}
        >
          <option value="">全部结果</option>
          <option value="success">成功</option>
          <option value="failure">失败</option>
        </select>
        <div className="logDates" role="group" aria-label="操作日期范围">
          <input
            type="date"
            aria-label="开始日期"
            value={start}
            max={end || undefined}
            onChange={(e) => change({ start: e.target.value })}
          />
          <span>至</span>
          <input
            type="date"
            aria-label="结束日期"
            value={end}
            min={start || undefined}
            onChange={(e) => change({ end: e.target.value })}
          />
          <button
            aria-label="清除日期"
            title="清除日期"
            disabled={!start && !end}
            onClick={() => change({ start: '', end: '' })}
          >
            <CloseCircleOutlined />
          </button>
        </div>
      </div>
      <section className="deskPanel logPanel" aria-label="操作日志">
        <div className="logScroll" ref={scrollArea} aria-busy={loading}>
          <table aria-label="操作记录">
            <colgroup>
              <col style={{ width: '15%' }} />
              <col style={{ width: '16%' }} />
              <col style={{ width: '14%' }} />
              <col />
              <col style={{ width: '18%' }} />
              <col style={{ width: 94 }} />
              <col style={{ width: 62 }} />
            </colgroup>
            <thead>
              <tr>
                <th>操作时间</th>
                <th>操作人</th>
                <th>操作类型</th>
                <th>操作内容</th>
                <th>IP / 出口位置</th>
                <th>结果</th>
                <th>详情</th>
              </tr>
            </thead>
            <tbody>
              {!error &&
                data?.list.map((row) => (
                  <tr key={row.id}>
                    <td>
                      <time dateTime={row.createdAt}>
                        {new Date(row.createdAt).toLocaleDateString('zh-CN')}
                        <small>
                          {new Date(row.createdAt).toLocaleTimeString('zh-CN', { hour12: false })}
                        </small>
                      </time>
                    </td>
                    <td>
                      {row.actor}
                      <small title={row.userId || row.visitorId}>
                        {row.userId || row.visitorId}
                      </small>
                    </td>
                    <td title={row.action}>{row.action}</td>
                    <td title={row.content || row.endpoint}>{row.content || row.endpoint}</td>
                    <td title={row.ip}>
                      {row.ip}
                      <small title={ipLabel(row)}>{ipLabel(row)}</small>
                      {row.estimate?.network && (
                        <small title={row.estimate.network}>{row.estimate.network}</small>
                      )}
                    </td>
                    <td>{result(row.status)}</td>
                    <td>
                      <button onClick={() => select(row)}>查看</button>
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
          {error || !data ? (
            <LoadingState error={error} retry={refresh} />
          ) : (
            !data.list.length && (
              <div className="logEmpty">{loading ? '正在查询…' : '没有符合条件的操作记录'}</div>
            )
          )}
        </div>
        <footer className="logPager">
          <small>
            共 {data?.total ?? 0} 条 · 每页 {pageSize} 条
          </small>
          <Pagination
            locale={zhCN.Pagination}
            current={page}
            pageSize={pageSize}
            total={data?.total ?? 0}
            showSizeChanger={false}
            showLessItems
            disabled={loading || !!error || !data?.total}
            onChange={(page) => change({ page })}
          />
        </footer>
      </section>
      {selected && (
        <DeskDialog title="操作详情" close={() => select(undefined)}>
          <dl className="logDetails">
            {Object.entries({
              操作时间: formatTime(selected.createdAt),
              操作人: selected.actor,
              用户ID: selected.userId || '—',
              访客ID: selected.visitorId,
              操作: selected.action,
              操作结果: result(selected.status),
              操作内容: selected.content || '—',
              请求地址: selected.endpoint,
              来源页面: selected.source || '未提供',
              IP地址: selected.ip,
              出口位置: selected.estimate?.location || selected.location,
              ...(selected.estimate?.source && { 定位来源: selected.estimate.source }),
              ...(selected.estimate?.alternative && {
                其他估算: 'ip2region · ' + selected.estimate.alternative,
              }),
              ...(selected.estimate?.provider && { 运营商: selected.estimate.provider }),
              ...(selected.estimate?.network && { 所属网络: selected.estimate.network }),
              ...(selected.estimate &&
                selected.estimate.location !== selected.location && {
                  记录时位置: selected.location,
                }),
              客户端: selected.userAgent || '未提供',
            }).map(([label, value]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
        </DeskDialog>
      )}
    </div>
  )
}
