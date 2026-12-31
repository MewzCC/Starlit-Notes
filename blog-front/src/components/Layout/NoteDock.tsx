import { Button, Progress, Slider } from 'antd'
import { flushSync } from 'react-dom'
import { useEffect, useRef, useState } from 'react'
import {
  ArrowUpOutlined,
  CloseOutlined,
  MinusOutlined,
  HolderOutlined,
  StepBackwardFilled,
  StepForwardFilled,
  PauseOutlined,
  CaretRightFilled,
  SoundOutlined,
  CustomerServiceOutlined,
  StarOutlined,
  MessageOutlined,
  SwapOutlined,
  RightOutlined,
} from '@ant-design/icons'
import { waitForSaves } from '../../views/Article/readingSync'
import { readingAPI, readingSession, demoReading } from '../../api/reading'
import { useReadingStore, type ReadingEntry } from '../../stores/readingStore'
import { useUserStore } from '../../stores/userStore'
import { useSettingsStore } from '../../stores/settingsStore'
import { getArticles } from '../../api/article'
import { message } from '../Message/MessageProvider'
import type { Route } from '../../types/route'
import { noteCover } from '../../utils/noteCover'
import './note-dock.css'

function time(value: number) {
  return Math.floor(value / 60) + ':' + String(Math.floor(value % 60)).padStart(2, '0')
}
export default function NoteDock({
  onNavigate,
  hidden,
}: {
  onNavigate: (r: Route) => void
  hidden: boolean
}) {
  const [open, setOpen] = useState(false)
  const [track, setTrack] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [duration, setDuration] = useState(0)
  const [seconds, setSeconds] = useState(0)
  const [volume, setVolume] = useState(false)
  const audio = useRef<HTMLAudioElement>(null)
  const panel = useRef<HTMLElement>(null)
  const drag = useRef<{ x: number; y: number }>()
  const owner = useUserStore((s) => s.userInfo?.id)
  const sessionId = useReadingStore((s) => s.sessionId)
  const local = useReadingStore((s) => s.entries.find((e) => e.progress !== 100))
  const [latest, setLatest] = useState<{
    sessionId: number
    item?: ReadingEntry
    status?: string
  }>()
  const last = latest?.sessionId === sessionId ? latest.item : undefined
  useEffect(() => {
    if (!open || hidden || (!owner && !demoReading)) return
    const signal = readingSession()
    let seq = 0
    async function refresh() {
      if (document.hidden) return
      const n = ++seq
      const valid = () => !signal.aborted && seq === n
      setLatest(undefined)
      try {
        await waitForSaves()
        if (!valid()) return
        const s = await readingAPI.settings()
        if (!valid()) return
        const item =
          s.mode === 'enabled'
            ? (await readingAPI.list('history', '', true)).items[0]
            : s.mode === 'unset'
              ? local
              : undefined
        if (valid())
          setLatest({
            sessionId,
            item,
            status: s.mode === 'paused' ? '已暂停阅读记录' : '暂无未读完的文章',
          })
      } catch {
        if (valid()) setLatest({ sessionId, status: '暂时无法读取进度' })
      }
    }
    void refresh()
    window.addEventListener('online', refresh)
    document.addEventListener('visibilitychange', refresh)
    return () => {
      seq++
      window.removeEventListener('online', refresh)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [sessionId, owner, open, hidden, local])
  const guestbook = useSettingsStore((s) => s.enableGuestbook)
  const go = (r: Route) => {
    setOpen(false)
    onNavigate(r)
  }
  const random = async () => {
    try {
      const { data } = await getArticles({ page: 1, pageSize: 1 })
      if (!data.data?.total) return message.info('暂时没有文章')
      const page = 1 + Math.floor(Math.random() * data.data.total)
      const item =
        page === 1
          ? data.data.list[0]
          : (await getArticles({ page, pageSize: 1 })).data.data.list[0]
      if (item) go({ name: 'article', params: { id: item.id } })
    } catch {
      /* interceptor */
    }
  }
  const play = () => audio.current?.play().catch(() => message.error('暂时无法播放'))
  const change = () => {
    const next = 1 - track
    flushSync(() => setTrack(next))
    void play()
  }
  useEffect(() => {
    const reset = () => panel.current?.removeAttribute('style')
    const escape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    window.addEventListener('resize', reset)
    window.addEventListener('keydown', escape)
    return () => {
      window.removeEventListener('resize', reset)
      window.removeEventListener('keydown', escape)
    }
  }, [])
  const triggers = (
    <>
      <Button
        type="text"
        className="notePlay"
        aria-label="随身听"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        {playing ? (
          <span className="noteWave">
            <i />
            <i />
            <i />
            <i />
            <i />
          </span>
        ) : (
          <CustomerServiceOutlined />
        )}
      </Button>
      <Button
        type="text"
        aria-label="返回顶部"
        onClick={() =>
          window.scrollTo({
            top: 0,
            behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
          })
        }
      >
        <ArrowUpOutlined />
      </Button>
    </>
  )
  return (
    <div className="noteDock" hidden={hidden}>
      <audio
        ref={audio}
        src={'/notes/song' + track + '.mp3'}
        preload={open ? 'metadata' : 'none'}
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={change}
        onLoadedMetadata={(e) => setDuration(e.currentTarget.duration)}
        onTimeUpdate={(e) => setSeconds(e.currentTarget.currentTime)}
      />
      {open && (
        <aside className="notePanel" aria-label="随身听" ref={panel}>
          <header>
            <strong
              onPointerDown={(e) => {
                const box = panel.current!.getBoundingClientRect()
                drag.current = { x: e.clientX - box.x, y: e.clientY - box.y }
                e.currentTarget.setPointerCapture(e.pointerId)
              }}
              onLostPointerCapture={() => (drag.current = undefined)}
              onPointerMove={(e) => {
                if (!drag.current) return
                const el = panel.current!
                el.style.left =
                  Math.max(
                    8,
                    Math.min(innerWidth - el.offsetWidth - 8, e.clientX - drag.current.x),
                  ) + 'px'
                el.style.top =
                  Math.max(
                    8,
                    Math.min(innerHeight - el.offsetHeight - 8, e.clientY - drag.current.y),
                  ) + 'px'
                el.style.bottom = 'auto'
                el.style.right = 'auto'
              }}
              onPointerUp={() => {
                const el = panel.current!
                if (!el.style.left) return
                const box = el.getBoundingClientRect()
                if (box.left < 40) el.style.left = '8px'
                if (innerWidth - box.right < 40) el.style.left = innerWidth - box.width - 8 + 'px'
              }}
            >
              <HolderOutlined /> 随身听
            </strong>
            <Button type="text" aria-label="最小化" onClick={() => setOpen(false)}>
              <MinusOutlined />
            </Button>
            <Button
              type="text"
              aria-label="关闭并暂停"
              onClick={() => {
                audio.current?.pause()
                setOpen(false)
              }}
            >
              <CloseOutlined />
            </Button>
          </header>
          <div className="noteTrack" data-track={track}>
            <div key={track} className="noteRecord" data-playing={playing}>
              <img src={'/notes/' + (track ? 5 : 3) + '.webp'} alt="" />
            </div>
            <div>
              <b>{track ? '沿海慢车' : '海边来信'}</b>
              <small>Starlit Notes</small>
              <Slider
                ariaLabelForHandle="播放进度"
                tooltip={{ open: false }}
                max={duration || 1}
                disabled={!duration}
                step={0.1}
                value={seconds}
                onChange={(value) => (audio.current!.currentTime = value)}
              />
              <small>
                {time(seconds)}
                <span>{time(duration)}</span>
              </small>
            </div>
          </div>
          <div className="noteControls">
            <Button type="text" aria-label="上一首" onClick={change}>
              <StepBackwardFilled />
            </Button>
            <Button
              type="text"
              className="notePlay"
              aria-label={playing ? '暂停' : '播放'}
              onClick={() => (playing ? audio.current?.pause() : play())}
            >
              {playing ? <PauseOutlined /> : <CaretRightFilled />}
            </Button>
            <Button type="text" aria-label="下一首" onClick={change}>
              <StepForwardFilled />
            </Button>
            <Button
              type="text"
              aria-label="音量"
              aria-expanded={volume}
              onClick={() => setVolume(!volume)}
            >
              <SoundOutlined />
            </Button>
          </div>
          {volume && (
            <Slider
              ariaLabelForHandle="调整音量"
              tooltip={{ open: false }}
              max={1}
              step={0.01}
              defaultValue={audio.current?.volume}
              onChange={(value) => (audio.current!.volume = value)}
            />
          )}
          <div className="noteResume">
            <b>继续阅读</b>
            <Button type="text" onClick={() => go({ name: 'user', params: { tab: 'history' } })}>
              全部记录 <RightOutlined />
            </Button>
          </div>
          {last ? (
            <Button
              type="text"
              className="noteLast"
              onClick={() => {
                useReadingStore.setState({ resume: last.id })
                go({ name: 'article', params: { id: last.id } })
              }}
            >
              <img src={last.cover || noteCover(last.id)} alt="" />
              <span>
                <b>{last.title}</b>
                <small>已读 {last.progress ?? 0}%</small>
                <Progress
                  percent={last.progress ?? 0}
                  showInfo={false}
                  size="small"
                  strokeColor="var(--accent)"
                />
              </span>
            </Button>
          ) : (
            <small>
              {owner || import.meta.env.MODE === 'demo'
                ? latest?.sessionId === sessionId
                  ? latest.status
                  : '正在读取进度…'
                : '登录后可继续阅读'}
            </small>
          )}
          <Button
            type="text"
            className="noteShelfLink"
            onClick={() => go({ name: 'user', params: { tab: 'history' } })}
          >
            阅读书架 · 历史与稍后再读
          </Button>
          <footer>
            <Button type="text" onClick={random}>
              <SwapOutlined />
              随机一篇
            </Button>
            <Button type="text" onClick={() => go({ name: 'user', params: { tab: 'favorites' } })}>
              <StarOutlined />
              我的收藏
            </Button>
            {guestbook && (
              <Button type="text" onClick={() => go({ name: 'guestbook' })}>
                <MessageOutlined />
                写留言
              </Button>
            )}
          </footer>
        </aside>
      )}
      {triggers}
    </div>
  )
}
