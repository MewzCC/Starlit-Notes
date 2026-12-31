import { Button, Slider } from 'antd'
import { useEffect, useRef, useState } from 'react'
import {
  LeftOutlined,
  RightOutlined,
  CameraOutlined,
  CloseOutlined,
  EyeInvisibleOutlined,
  EyeOutlined,
  SunOutlined,
} from '@ant-design/icons'
import { useSettingsStore } from '../../stores/settingsStore'
import { formatIslandTime, islandMinutes } from './dayCycle'
import { viewpoints } from './viewpoints'
import type { ResidentTelemetry } from './island'
import './photo-mode.css'

type Props = {
  index: number
  subjects: ResidentTelemetry[]
  hour: number
  onChange: (id: number) => void
  onExit: () => void
  onCapture: () => Promise<Blob>
}

export default function PhotoMode({ index, hour, onChange, onExit, onCapture, subjects }: Props) {
  const [hidden, setHidden] = useState(false)
  const [message, setMessage] = useState('')
  const close = useRef<HTMLButtonElement>(null)
  const setHour = useSettingsStore((s) => s.setIslandHour)
  const track = index >= viewpoints.length
  const first = track ? viewpoints.length : 0
  const total = track ? subjects.length : viewpoints.length
  const title = track ? subjects[index - first].name : viewpoints[index].name
  const change = (step: number) => onChange(first + ((index - first + step + total) % total))
  const capture = async () => {
    try {
      const data = await onCapture()
      const url = URL.createObjectURL(data)
      const a = document.createElement('a')
      a.download = 'Starlit-Notes-' + title + '-' + formatIslandTime(hour).replace(':', '') + '.png'
      a.href = url
      a.click()
      setTimeout(() => URL.revokeObjectURL(url), 15000)
      setMessage('照片已生成')
    } catch {
      setMessage('暂时无法生成照片')
    }
  }
  useEffect(() => {
    close.current?.focus({ preventScroll: true })
    return () =>
      document.querySelector<HTMLElement>('.drift__canvas')?.focus({ preventScroll: true })
  }, [])
  useEffect(() => {
    if (!message) return
    const timer = setTimeout(() => setMessage(''), 2000)
    return () => clearTimeout(timer)
  }, [message])
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.code === 'KeyH' && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey)
        setHidden((v) => !v)
      if (e.target instanceof HTMLElement && e.target.closest('input,[role="slider"]')) return
      if (e.code === 'ArrowLeft' || e.code === 'ArrowRight') {
        e.preventDefault()
        onChange(first + ((index - first + (e.code === 'ArrowLeft' ? -1 : 1) + total) % total))
      }
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [index, onChange, first, total])
  return (
    <section className="photoMode" aria-label="海岛取景" data-clean={hidden}>
      <div className="photoMode__top">
        <Button
          type="text"
          rootClassName="uiAction"
          aria-label={hidden ? '显示取景工具' : '隐藏取景工具'}
          onClick={() => setHidden(!hidden)}
          title="H"
        >
          {hidden ? <EyeOutlined /> : <EyeInvisibleOutlined />}
        </Button>
        {!hidden && (
          <Button
            type="text"
            rootClassName="uiAction"
            ref={close}
            aria-label="退出取景"
            onClick={onExit}
          >
            <CloseOutlined />
          </Button>
        )}
      </div>
      {!hidden && (
        <>
          <header>
            <span>
              {track ? 'ISLAND LIFE' : 'STARLIT NOTES'} &nbsp; / &nbsp;{' '}
              {String(index - first + 1).padStart(2, '0')}
            </span>
            <h2 aria-live="polite">{title}</h2>
            {!!subjects.length && (
              <Button
                type="text"
                rootClassName="uiAction"
                className="photoMode__switch"
                onClick={() => onChange(track ? 0 : viewpoints.length)}
              >
                {track ? '切换到风景' : '跟拍岛民'}
              </Button>
            )}
          </header>
          <div className="photoMode__tools">
            <span className="photoMode__hint">拖动环视 · 滚轮或双指缩放</span>
            {message && <div role="status">{message}</div>}
            <div className="photoMode__light">
              <SunOutlined />
              <Slider
                tooltip={{ open: false }}
                ariaLabelForHandle="取景时间"
                min={0}
                max={1439}
                value={islandMinutes(hour)}
                ariaValueTextFormatterForHandle={() => formatIslandTime(hour)}
                onChange={(value) => setHour(value / 60)}
              />
              <time>{formatIslandTime(hour)}</time>
            </div>
            <nav aria-label="切换机位">
              <Button
                type="text"
                rootClassName="uiAction"
                aria-label="上一个机位"
                onClick={() => change(-1)}
              >
                <LeftOutlined />
              </Button>
              <Button
                type="text"
                rootClassName="uiAction"
                className="photoMode__shutter"
                aria-label="保存无界面照片"
                title="保存无界面照片"
                onClick={() => void capture()}
              >
                <CameraOutlined />
              </Button>
              <Button
                type="text"
                rootClassName="uiAction"
                aria-label="下一个机位"
                onClick={() => change(1)}
              >
                <RightOutlined />
              </Button>
            </nav>
          </div>
        </>
      )}
    </section>
  )
}
