import { Button } from 'antd'
import { useEffect, useState } from 'react'
import { LeftOutlined, RightOutlined } from '@ant-design/icons'
import { readingAPI, type MonthReadings } from '../../api/reading'
import { waitForSaves } from '../Article/readingSync'

const pad = (n: number) => String(n).padStart(2, '0')
const weeks = ['一', '二', '三', '四', '五', '六', '日']

type Props = { date: string; select: (date: string) => void; version: number }
export default function ReadingCalendar({ date, select, version }: Props) {
  const [month, setMonth] = useState(
    () => date.slice(0, 7) || new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 7),
  )
  const [year, num] = month.split('-').map(Number)
  const length = new Date(Date.UTC(year, num, 0)).getUTCDate()
  const offset = (new Date(Date.UTC(year, num - 1, 1)).getUTCDay() + 6) % 7
  const [data, setData] = useState<MonthReadings>()
  const [error, setError] = useState(false)
  const [retry, setRetry] = useState(0)
  const [today, setToday] = useState('')
  useEffect(() => {
    let active = true
    setError(false)
    setData(undefined)
    waitForSaves()
      .then(() => (active ? readingAPI.calendar(month) : undefined))
      .then((result) => {
        if (!active || !result) return
        setToday(result.today)
        setData(result)
      })
      .catch(() => {
        if (active) setError(true)
      })
    return () => {
      active = false
    }
  }, [month, retry, version])
  useEffect(() => {
    if (!data || date) return
    select(data.days.at(-1)?.date ?? (data.today.startsWith(month) ? data.today : month + '-01'))
  }, [data, date, month, select])
  function turn(delta: number) {
    setData(undefined)
    const next = new Date(Date.UTC(year, num - 1 + delta, 1))
    select('')
    setMonth(next.toISOString().slice(0, 7))
  }
  const counts = new Map(data?.days.map((d) => [d.date, d.count]))
  return (
    <section className="readMonth" aria-label="阅读日历">
      <div className="monthBar">
        <Button
          type="text"
          rootClassName="uiAction"
          aria-label="上个月"
          disabled={month === '1000-01'}
          onClick={() => turn(-1)}
        >
          <LeftOutlined />
        </Button>
        <strong aria-live="polite">
          {year} 年 {num} 月
        </strong>
        <Button
          type="text"
          rootClassName="uiAction"
          aria-label="下个月"
          disabled={month === '9999-12'}
          onClick={() => turn(1)}
        >
          <RightOutlined />
        </Button>
        <Button
          type="text"
          rootClassName="uiAction"
          className="monthToday"
          disabled={!today}
          onClick={() => {
            setMonth(today.slice(0, 7))
            select(today)
          }}
        >
          今天
        </Button>
      </div>
      {error ? (
        <p role="alert">
          日历加载失败{' '}
          <Button type="text" rootClassName="uiAction" onClick={() => setRetry((n) => n + 1)}>
            重试
          </Button>
        </p>
      ) : !data ? (
        <p role="status">正在读取日历…</p>
      ) : (
        <>
          <div className="monthGrid">
            {weeks.map((d) => (
              <span key={d}>{d}</span>
            ))}
            {Array.from({ length }, (_, i) => {
              const day = month + '-' + pad(i + 1)
              const count = counts.get(day) ?? 0
              return (
                <Button
                  type="text"
                  rootClassName="uiAction"
                  key={day}
                  className={count ? 'readDay' : ''}
                  aria-current={day === data.today ? 'date' : undefined}
                  aria-pressed={date === day}
                  aria-label={day + '，阅读 ' + count + ' 篇'}
                  style={i === 0 ? { gridColumnStart: offset + 1 } : undefined}
                  onClick={() => select(day)}
                >
                  <span>{i + 1}</span>
                  <small>{count ? count + ' 篇' : ''}</small>
                </Button>
              )
            })}
          </div>
          <div className="monthLegend">
            <span>
              本月阅读 <b>{data.days.length}</b> 天
            </span>
            <span>北京时间 · 同日同篇计一次</span>
          </div>
        </>
      )}
    </section>
  )
}
