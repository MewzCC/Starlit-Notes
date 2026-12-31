import { Button } from 'antd'
import { useState } from 'react'
import {
  ArrowRightOutlined,
  EditOutlined,
  EyeOutlined,
  FileTextOutlined,
  HeartOutlined,
  MessageOutlined,
  ReloadOutlined,
  StarOutlined,
} from '@ant-design/icons'
import { getDashboard, type DashboardData } from '../../../api/workspace'
import { noteCover } from '../../../utils/noteCover'
import { useResource } from './useResource'
import { LoadingState } from './WorkspaceUI'

const fmt = (n: number) => n.toLocaleString('zh-CN')
const short = (day: string) => day.slice(5).replace('-', '/')
const demo = import.meta.env.DEV && import.meta.env.MODE === 'demo'
function Trend({ trend }: { trend: DashboardData['trend'] }) {
  const [days, setDays] = useState(7)
  const [cursor, setCursor] = useState<number>()
  const data = trend.slice(-days)
  const max = Math.max(4, ...data.map((p) => p.views))
  const unit = 10 ** Math.floor(Math.log10(max / 4))
  const step = Math.ceil(max / 4 / unit) * unit
  const points = data.map((d, i) => ({
    x: data.length === 1 ? 50 : (i * 100) / (data.length - 1),
    y: 100 - (d.views * 25) / step,
    ...d,
  }))
  const line = points
    .map(({ x, y }, i) => {
      if (!i) return 'M' + x + ',' + y
      const last = points[i - 1],
        dx = (x - last.x) * 0.42
      return 'C' + (last.x + dx) + ',' + last.y + ' ' + (x - dx) + ',' + y + ' ' + x + ',' + y
    })
    .join(' ')
  const active = cursor === undefined ? undefined : points[cursor]
  const labels = new Set(
    Array.from({ length: Math.min(7, data.length) }, (_, i) =>
      Math.round((i * (data.length - 1)) / Math.max(1, Math.min(6, data.length - 1))),
    ),
  )
  return (
    <section className="deskPanel deskTrend">
      <header>
        <h3>阅读趋势</h3>
        <div className="deskSegment">
          {[7, 30].map((n) => (
            <Button
              type="text"
              rootClassName="uiAction"
              key={n}
              aria-pressed={days === n}
              onClick={() => {
                setDays(n)
                setCursor(undefined)
              }}
            >
              近 {n} 天
            </Button>
          ))}
        </div>
      </header>
      <div className="trendNote">
        <i />
        阅读量 <b>{fmt(data.reduce((n, d) => n + d.views, 0))}</b> 次{' '}
        {data.length < days && data.length > 0 && <span>从 {short(data[0].day)} 开始记录</span>}
      </div>
      <div
        className="trendPlot"
        role="slider"
        aria-label="每日阅读量"
        tabIndex={0}
        aria-valuemin={1}
        aria-valuemax={data.length}
        aria-valuenow={(cursor ?? data.length - 1) + 1}
        aria-valuetext={
          data.length
            ? (active ?? data[data.length - 1]).day +
              ' 阅读 ' +
              (active ?? data[data.length - 1]).views +
              ' 次'
            : ''
        }
        onPointerMove={(e) => {
          const box = e.currentTarget.getBoundingClientRect()
          setCursor(
            Math.max(
              0,
              Math.min(
                data.length - 1,
                Math.round(((e.clientX - box.left) / box.width) * (data.length - 1)),
              ),
            ),
          )
        }}
        onFocus={() => setCursor(data.length - 1)}
        onKeyDown={(e) => {
          if (['ArrowLeft', 'ArrowRight'].includes(e.key)) {
            e.preventDefault()
            setCursor(
              Math.min(
                data.length - 1,
                Math.max(0, (cursor ?? data.length - 1) + (e.key === 'ArrowLeft' ? -1 : 1)),
              ),
            )
          }
        }}
        onBlur={() => setCursor(undefined)}
        onPointerLeave={() => setCursor(undefined)}
      >
        {[0, 1, 2, 3, 4].map((n) => (
          <div className="plotRule" key={n} style={{ bottom: n * 25 + '%' }}>
            <span>{fmt(n * step)}</span>
          </div>
        ))}
        {data.length > 1 && (
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden key={days}>
            <defs>
              <linearGradient id="readingFill" x1="0" y1="0" x2="0" y2="1">
                <stop stopColor="currentColor" stopOpacity=".25" />
                <stop offset="1" stopColor="currentColor" stopOpacity=".015" />
              </linearGradient>
            </defs>
            <path d={line + ' L100,100 L0,100Z'} fill="url(#readingFill)" />
            <path
              d={line}
              stroke="currentColor"
              strokeWidth="3"
              vectorEffect="non-scaling-stroke"
              fill="none"
              strokeLinecap="round"
            />
          </svg>
        )}
        {points.map(({ x, y, day }, i) => (
          <div className="plotPoint" key={day} style={{ left: x + '%' }}>
            {(data.length <= 7 || cursor === i || i === data.length - 1) && (
              <i style={{ top: y + '%' }} />
            )}
            {labels.has(i) && (
              <span
                className={[...labels].indexOf(i) % 2 && labels.size > 4 ? 'hideSmall' : undefined}
              >
                {short(day)}
              </span>
            )}
          </div>
        ))}
        {active && (
          <div className="plotCursor" style={{ left: active.x + '%' }}>
            <b
              style={{
                transform:
                  'translateX(' + (active.x > 75 ? '-100' : active.x < 25 ? '0' : '-50') + '%)',
              }}
            >
              {short(active.day)} · {fmt(active.views)} 次
            </b>
          </div>
        )}
      </div>
    </section>
  )
}
function Categories({ data }: { data: DashboardData }) {
  const [hover, setHover] = useState<number>()
  const items = data.categories.slice(0, 5)
  if (data.categories.length > 5)
    items.splice(4, 1, {
      name: '其他',
      count: data.categories.slice(4).reduce((n, a) => n + a.count, 0),
    })
  const colors = ['var(--chart-red)', '#60998e', '#e5aa58', '#8097cb', '#a98eae']
  const selected = hover === undefined ? undefined : items[hover]
  const angle = (index: number) =>
    (items.slice(0, index).reduce((n, i) => n + i.count, 0) * 100) / data.posts
  return (
    <section className="deskPanel deskGroups">
      <header>
        <h3>文章分类</h3>
        <small>{data.categories.length} 个分类</small>
      </header>
      {!data.posts ? (
        <p className="deskEmpty">发布文章后可查看分类占比</p>
      ) : (
        <div className="ringBody">
          <div className="deskRing">
            <svg viewBox="0 0 120 120">
              {items.map((item, i) => (
                <circle
                  key={i}
                  cx="60"
                  cy="60"
                  r="50"
                  strokeWidth="15"
                  fill="none"
                  stroke={colors[i]}
                  pathLength="100"
                  strokeDasharray={
                    Math.max(0.1, (item.count * 100) / data.posts - (items.length > 1 ? 1 : 0)) +
                    ' 100'
                  }
                  strokeDashoffset={-angle(i)}
                  opacity={!selected || i === hover ? 1 : 0.35}
                  onMouseEnter={() => setHover(i)}
                  onMouseLeave={() => setHover(undefined)}
                />
              ))}
            </svg>
            <div>
              <strong>{fmt(selected?.count ?? data.posts)}</strong>
              <small>{selected?.name || '已发布'}</small>
            </div>
          </div>
          <div className="ringLegend">
            {items.map((item, i) => (
              <div
                key={i}
                onMouseEnter={() => setHover(i)}
                onMouseLeave={() => setHover(undefined)}
              >
                <i style={{ background: colors[i] }} />
                <span>{item.name}</span>
                <b>{item.count} 篇</b>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  )
}

export default function Dashboard({
  onWrite,
  onRead,
  onManage,
}: {
  onWrite: () => void
  onRead: (id: string) => void
  onManage: () => void
}) {
  const { data, error, refresh, loading } = useResource(getDashboard)
  return (
    <div className="desk dashboard">
      <header className="deskHeading">
        <div>
          <h2>数据看板</h2>
          <p>
            {demo ? '演示数据 · ' : ''}
            {data?.trend.at(-1)?.day.replaceAll('-', ' / ')}
            {data ? ' · 已发布文章概览' : ''}
          </p>
        </div>
        <div>
          <Button
            type="text"
            rootClassName="uiAction"
            aria-label="刷新统计"
            disabled={loading}
            onClick={refresh}
          >
            <ReloadOutlined spin={loading} />
          </Button>
          <Button
            type="text"
            rootClassName="uiAction"
            className="deskPrimary"
            onClick={() => onWrite()}
          >
            <EditOutlined />
            写文章
          </Button>
        </div>
      </header>
      {error || !data ? (
        <LoadingState error={error} retry={refresh} />
      ) : (
        <>
          <section className="deskPanel deskTotals">
            {[
              ['已发布文章', data.posts, <FileTextOutlined />],
              ['累计阅读', data.views, <EyeOutlined />],
              ['获得点赞', data.likes, <HeartOutlined />],
              ['被收藏', data.favorites, <StarOutlined />],
              ['收到评论', data.comments, <MessageOutlined />],
            ].map(([label, n, icon]) => (
              <div key={String(label)}>
                <span>
                  {icon}
                  {label}
                </span>
                <strong>{fmt(Number(n))}</strong>
              </div>
            ))}
          </section>
          <div className="deskGrid">
            <Trend trend={data.trend} />
            <Categories data={data} />
            <section className="deskPanel deskRank">
              <header>
                <h3>热门文章</h3>
                <Button type="text" rootClassName="uiAction" onClick={onManage}>
                  全部文章 <ArrowRightOutlined />
                </Button>
              </header>
              {data.top.length ? (
                <>
                  {data.top.map((a, i) => (
                    <Button
                      type="text"
                      rootClassName="uiAction"
                      className="rankRow"
                      key={a.id}
                      onClick={() => onRead(a.id)}
                    >
                      <b>0{i + 1}</b>
                      <img src={a.cover || noteCover(a.id)} alt="" />
                      <span>{a.title}</span>
                      <i>
                        <i
                          style={{ width: (a.views * 100) / Math.max(1, data.top[0].views) + '%' }}
                        />
                      </i>
                      <small>
                        <EyeOutlined /> {fmt(a.views)}
                      </small>
                    </Button>
                  ))}
                </>
              ) : (
                <p className="deskEmpty">还没有公开文章</p>
              )}
            </section>
            <section className="deskPanel deskComments">
              <header>
                <h3>最新评论</h3>
              </header>
              {data.recent.length ? (
                data.recent.map((c, i) => (
                  <Button type="text" rootClassName="uiAction" key={i} onClick={() => onRead(c.id)}>
                    <b>{c.author.slice(0, 1)}</b>
                    <div>
                      <span>{c.author}</span>
                      <small>{c.title}</small>
                      <p>{c.text}</p>
                    </div>
                  </Button>
                ))
              ) : (
                <p className="deskEmpty">暂时还没有评论</p>
              )}
            </section>
          </div>
        </>
      )}
    </div>
  )
}
