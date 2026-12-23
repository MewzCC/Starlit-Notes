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

const presets = [
  ['清晨', 6.5],
  ['正午', 12],
  ['日落', 17.75],
  ['夜色', 22],
] as const
type Props = { hour: number; dark: boolean; onCamera: () => void }

export default function IslandClock({ hour, dark, onCamera }: Props) {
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
      <button
        aria-label="自动昼夜循环"
        aria-pressed={auto}
        onClick={() => (auto ? setHour(hour) : setAuto(true))}
        title={auto ? '每 8 分钟一个昼夜，点击固定当前时刻' : '恢复昼夜循环'}
      >
        {dark ? <MoonOutlined /> : <SunOutlined />}
        <time>{formatIslandTime(hour)}</time>
        <span>{auto ? '自动' : '固定'}</span>
      </button>
      <button
        ref={toggle}
        className="islandClock__toggle"
        aria-label="调节时间和海风"
        title="时间、海风与取景"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        {open ? <CloseOutlined /> : <ControlOutlined />}
      </button>
      {open && (
        <section className="islandClock__sheet" aria-label="海岛光影">
          <div className="islandClock__row">
            <strong>岛屿时间</strong>
            <time>{formatIslandTime(hour)}</time>
          </div>
          <input
            type="range"
            className="islandClock__day"
            aria-label="选择岛屿时间"
            min={0}
            max={1439}
            value={islandMinutes(hour)}
            aria-valuetext={formatIslandTime(hour)}
            onChange={(e) => setHour(e.target.valueAsNumber / 60)}
          />
          <div className="islandClock__presets">
            {presets.map(([name, h]) => (
              <button
                aria-pressed={!auto && Math.abs(h - hour) < 1 / 61}
                key={name}
                onClick={() => setHour(h)}
              >
                {name}
              </button>
            ))}
          </div>
          <div className="islandClock__row">
            <strong>海风</strong>
            <span>
              {breeze === 0 ? '无风' : breeze < 0.8 ? '微风' : breeze < 1.4 ? '和风' : '强风'}
            </span>
          </div>
          <input
            type="range"
            aria-label="海风强度"
            min={0}
            max={2}
            step={0.1}
            value={breeze}
            onChange={(e) => setWind(e.target.valueAsNumber)}
          />
          <button
            className="islandClock__camera"
            aria-label="海岛取景"
            onClick={() => {
              setOpen(false)
              onCamera()
            }}
          >
            <CameraOutlined /> 海岛取景
          </button>
        </section>
      )}
    </aside>
  )
}
