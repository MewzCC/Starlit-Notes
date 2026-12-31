import { Button, Slider, Typography } from 'antd'
import { useEffect, useRef, useState } from 'react'
import {
  CameraOutlined,
  CloseOutlined,
  ControlOutlined,
  MoonOutlined,
  SunOutlined,
} from '@ant-design/icons'
import { useSettingsStore } from '../../stores/settingsStore'
import { formatIslandTime, islandMinutes } from './dayCycle'
import './island-clock.css'
import type { IslandClimate } from './useIslandClimate'

const weatherNames = { sunny: '晴', cloudy: '多云', rain: '雨', snow: '雪', fog: '雾' }
const presets = [
  ['清晨', 6.5],
  ['正午', 12],
  ['日落', 17.75],
  ['夜色', 22],
] as const
type Props = { climate: IslandClimate; hour: number; dark: boolean; onCamera: () => void }

export default function IslandClock({ climate, hour, dark, onCamera }: Props) {
  const [open, setOpen] = useState(false)
  const panel = useRef<HTMLElement>(null)
  const toggle = useRef<HTMLButtonElement>(null)
  const {
    islandDayCycle: auto,
    setIslandDayCycle: setAuto,
    setIslandHour: setHour,
    islandBreeze: breeze,
    setIslandBreeze: setWind,
  } = useSettingsStore()
  useEffect(() => {
    if (!open) return
    const close = (e: PointerEvent) => {
      if (!panel.current?.contains(e.target as Node)) setOpen(false)
    }
    const keyboard = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation()
        setOpen(false)
        toggle.current?.focus()
      }
    }
    window.addEventListener('pointerdown', close, true)
    window.addEventListener('keydown', keyboard, true)
    return () => {
      window.removeEventListener('pointerdown', close, true)
      window.removeEventListener('keydown', keyboard, true)
    }
  }, [open])
  return (
    <aside className="drift__clock" aria-label="岛屿时间" ref={panel}>
      <Button
        type="text"
        rootClassName="uiAction"
        aria-label="跟随现实时间"
        aria-pressed={auto}
        onClick={() => (auto ? setHour(hour) : setAuto(true))}
        title={
          auto
            ? `${climate.conditions?.location || '设备当地'} · 现实时间，点击固定当前光影`
            : '恢复现实时间'
        }
      >
        {dark ? <MoonOutlined /> : <SunOutlined />}
        <time>{formatIslandTime(hour)}</time>
        <span>
          {climate.weather
            ? `${weatherNames[climate.weather]} ${Math.round(climate.conditions?.temperature ?? 0)}°`
            : climate.loading
              ? '获取天气…'
              : '天气未同步'}
          {!auto && ' · 取景'}
        </span>
      </Button>
      <Button
        type="text"
        rootClassName="uiAction"
        ref={toggle}
        className="islandClock__toggle"
        aria-label="调节时间和海风"
        title="时间、海风与取景"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        {open ? <CloseOutlined /> : <ControlOutlined />}
      </Button>
      {open && (
        <section className="islandClock__sheet" aria-label="海岛光影">
          <div className="islandClock__climate" role="status">
            <strong>
              {climate.conditions?.location ||
                (climate.loading ? '正在定位 IP 所在地…' : '位置未获取')}
            </strong>
            <span>
              {new Intl.DateTimeFormat('zh-CN', {
                timeZone: climate.conditions?.timeZone,
                dateStyle: 'medium',
                timeStyle: 'short',
              }).format(climate.now)}
            </span>
            <small>{climate.conditions?.timeZone || '设备时区'} · IP 定位为近似位置</small>
            <span>
              {climate.weather
                ? `${{ sunny: '☀️ 晴天', cloudy: '☁️ 多云', rain: '🌧️ 雨天', snow: '❄️ 雪天', fog: '🌫️ 雾天' }[climate.weather]} · ${climate.conditions?.temperature?.toFixed(1)} °C`
                : climate.loading
                  ? '正在获取天气…'
                  : climate.conditions?.message || '天气数据已过期'}
            </span>
            {climate.conditions?.windSpeed !== undefined && climate.weather && (
              <small>实际风速 {climate.conditions.windSpeed.toFixed(1)} km/h</small>
            )}
            {climate.conditions?.observedAt && (
              <small>
                天气更新于{' '}
                {new Intl.DateTimeFormat('zh-CN', {
                  timeZone: climate.conditions.timeZone,
                  hour: '2-digit',
                  minute: '2-digit',
                }).format(Date.parse(climate.conditions.observedAt))}
              </small>
            )}
            <small>
              <Typography.Link href="https://open-meteo.com/" target="_blank" rel="noreferrer">
                天气：Open-Meteo
              </Typography.Link>{' '}
              · 定位：IPWho.is
            </small>
            <Button
              type="text"
              rootClassName="uiAction"
              onClick={climate.retry}
              disabled={climate.loading}
            >
              刷新天气与节日
            </Button>
            {climate.holiday && <span>🎉 {climate.holiday.name}</span>}
            {climate.holidayError && <small>{climate.holidayError}</small>}
          </div>
          <div className="islandClock__row">
            <strong>取景光影</strong>
            <time>{formatIslandTime(hour)}</time>
          </div>
          <Slider
            tooltip={{ open: false }}
            className="islandClock__day"
            ariaLabelForHandle="选择岛屿时间"
            min={0}
            max={1439}
            value={islandMinutes(hour)}
            ariaValueTextFormatterForHandle={() => formatIslandTime(hour)}
            onChange={(value) => setHour(value / 60)}
          />
          <div className="islandClock__presets">
            {presets.map(([name, h]) => (
              <Button
                type="text"
                rootClassName="uiAction"
                aria-pressed={!auto && Math.abs(h - hour) < 1 / 61}
                key={name}
                onClick={() => setHour(h)}
              >
                {name}
              </Button>
            ))}
          </div>
          <div className="islandClock__row">
            <strong>取景海风</strong>
            <span>
              {breeze === 0 ? '无风' : breeze < 0.8 ? '微风' : breeze < 1.4 ? '和风' : '强风'}
            </span>
          </div>
          <Slider
            tooltip={{ open: false }}
            ariaLabelForHandle="海风强度"
            min={0}
            max={2}
            step={0.1}
            value={breeze}
            onChange={(value) => setWind(value)}
          />
          <Button
            type="text"
            rootClassName="uiAction"
            className="islandClock__camera"
            aria-label="海岛取景"
            onClick={() => {
              setOpen(false)
              onCamera()
            }}
          >
            <CameraOutlined /> 海岛取景
          </Button>
        </section>
      )}
    </aside>
  )
}
