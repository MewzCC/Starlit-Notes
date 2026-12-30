import { useCallback, useEffect, useRef, useState } from 'react'
import { getActiveHolidays, getConditions, type Conditions, type Holiday } from '../../api/island'
import { useUserStore } from '../../stores/userStore'

export function localHour(at: number, timeZone?: string) {
  if (!timeZone) {
    const d = new Date(at)
    return d.getHours() + d.getMinutes() / 60 + d.getSeconds() / 3600
  }
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone,
    hourCycle: 'h23',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).formatToParts(at)
  const value = (key: string) => Number(parts.find((p) => p.type === key)?.value ?? 0)
  return value('hour') + value('minute') / 60 + value('second') / 3600
}
export function visibleHoliday(items: Holiday[], at: number) {
  return items
    .filter(
      (h) =>
        h.enabled &&
        at >= Date.parse(h.startsAt) &&
        at < Date.parse(h.startsAt) + h.durationMinutes * 60000,
    )
    .sort(
      (a, b) =>
        b.priority - a.priority ||
        Date.parse(b.startsAt) - Date.parse(a.startsAt) ||
        a.id.localeCompare(b.id),
    )[0]
}
export default function useIslandClimate() {
  const token = useUserStore((s) => s.token)
  const [conditions, setConditions] = useState<Conditions>()
  const [holidays, setHolidays] = useState<Holiday[]>([])
  const [now, setNow] = useState(Date.now)
  const [refreshKey, setRefreshKey] = useState(0)
  const [loading, setLoading] = useState(true)
  const anchor = useRef<{ at: number; monotonic: number }>()
  const [holidayError, setHolidayError] = useState('')
  const retry = useCallback(() => setRefreshKey((k) => k + 1), [])
  useEffect(() => {
    const timer = window.setInterval(
      () =>
        setNow(
          anchor.current
            ? anchor.current.at + performance.now() - anchor.current.monotonic
            : Date.now(),
        ),
      1000,
    )
    return () => clearInterval(timer)
  }, [])
  useEffect(() => {
    let active = true
    let weatherTimer: number
    let holidayTimer: number
    const weather = async () => {
      let delay = 60000
      try {
        const data = await getConditions()
        if (!active) return
        setConditions(data)
        anchor.current = { at: Date.parse(data.serverNow), monotonic: performance.now() }
        setNow(anchor.current.at)
        delay = data.status === 'ready' ? 15 * 60000 : 60000
      } catch {
        if (active)
          setConditions((old) =>
            old
              ? { ...old, status: 'unavailable', message: '天气连接失败，稍后自动重试' }
              : {
                  status: 'unavailable',
                  weatherCode: 0,
                  serverNow: new Date().toISOString(),
                  message: '天气连接失败，使用设备时间',
                },
          )
      } finally {
        if (active) {
          setLoading(false)
          weatherTimer = window.setTimeout(weather, delay)
        }
      }
    }
    const festivals = async () => {
      try {
        const data = await getActiveHolidays()
        if (active) {
          setHolidays(data)
          setHolidayError('')
        }
      } catch {
        if (active) {
          setHolidays([])
          setHolidayError('节日配置暂不可用')
        }
      } finally {
        if (active) holidayTimer = window.setTimeout(festivals, 30000)
      }
    }
    setLoading(true)
    void weather()
    void festivals()
    const focus = () => {
      clearTimeout(weatherTimer)
      clearTimeout(holidayTimer)
      void weather()
      void festivals()
    }
    window.addEventListener('online', focus)
    return () => {
      active = false
      clearTimeout(weatherTimer)
      clearTimeout(holidayTimer)
      window.removeEventListener('online', focus)
    }
  }, [token, refreshKey])
  const holiday = visibleHoliday(holidays, now)
  const weather =
    conditions?.status === 'ready' &&
    conditions.observedAt &&
    now - Date.parse(conditions.observedAt) < 2 * 3600000
      ? conditions.weather
      : undefined
  return {
    conditions,
    holiday,
    holidayError,
    weather,
    now,
    hour: localHour(now, conditions?.timeZone),
    loading,
    retry,
  }
}
export type IslandClimate = ReturnType<typeof useIslandClimate>
