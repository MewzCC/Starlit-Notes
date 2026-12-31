import { Button } from 'antd'
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import {
  ArrowLeftOutlined,
  CloseOutlined,
  CompassOutlined,
  MoonOutlined,
  SunOutlined,
  BookOutlined,
  RightOutlined,
  UnorderedListOutlined,
} from '@ant-design/icons'
import { useSettingsStore } from '../../stores/settingsStore'
import { urlToRoute } from '../../utils/routing'
import type { Route } from '../../types/route'
import ModeSwitch from '../../components/Layout/ModeSwitch'
import {
  chapterFor,
  chapters,
  titles as labels,
  chapterOrder as order,
  stationSymbols as symbols,
} from './chapters'
import { travelStops, type StationId } from './island'
import StationArt from './StationArt'
import { JournalContext } from './journalState'
import './island-book.css'
import './station-chapters.css'

type Props = {
  assistantHost?: (host: HTMLDivElement | null) => void
  route: Route
  turn: { pages: Route[]; backward: boolean }
  dark: boolean
  onNavigate: (route: Route) => void
  onBack: () => void
  onClose: () => void
  onSwitch: () => void
  children: ReactNode
}

function RouteLine() {
  return (
    <svg aria-hidden="true" viewBox="0 0 320 260" className="islandBook__route">
      <path
        d="M-17 186C20 124 62 255 164 219S294 159 283 116S216 127 275 128S368 52 270 43S196 86 133 48S44 18 19 48S5 116 28 106S31 75 12 98L-14 132"
        stroke="currentColor"
        strokeWidth="1.4"
        fill="none"
        strokeDasharray="5 5"
      />
      <circle cx="46" cy="191" r="4" fill="currentColor" />
      <path d="M275 49l14-7-17-4 2 4-8 2v3l9-1Z" fill="currentColor" />
    </svg>
  )
}

export default function IslandBook({
  assistantHost,
  route,
  turn,
  dark,
  onNavigate,
  onBack,
  onClose,
  onSwitch,
  children,
}: Props) {
  const { enableGuestbook, setTheme, setIslandDayCycle } = useSettingsStore()
  const dialog = useRef<HTMLDivElement>(null)
  const scroller = useRef<HTMLDivElement>(null)
  const offsets = useRef<number[]>([])
  const [memory] = useState(() => new Map<string, unknown>())
  const saveOffset = () => {
    if (scroller.current) offsets.current[turn.pages.length] = scroller.current.scrollTop
  }
  const [menuOpen, setMenuOpen] = useState(false)
  const [closing, setClosing] = useState(false)
  const station = chapterFor(route)
  const stop = travelStops.find((s) => s.id === station)!
  const Symbol = symbols[station]
  const chapter = String(order.indexOf(station) + 1).padStart(2, '0')
  const title =
    route.name === 'notifications'
      ? '消息中心'
      : route.name === 'auth'
        ? '通行证'
        : route.name === 'user'
          ? '个人中心'
          : labels[station]
  const accountPage =
    route.name === 'notifications' || route.name === 'auth' || route.name === 'user'
  const landmark =
    route.name === 'notifications' ? '海岛信箱' : accountPage ? title : stop.name.split(' / ')[0]
  const open = (id: StationId) => {
    setMenuOpen(false)
    onNavigate(chapters[id])
  }
  const close = () => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) onClose()
    else setClosing(true)
  }
  useEffect(() => {
    if (!closing) return
    const timer = window.setTimeout(
      onClose,
      window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 300,
    )
    return () => window.clearTimeout(timer)
  }, [closing, onClose])

  useLayoutEffect(() => {
    const root = dialog.current!
    const background = Array.from(root.parentElement!.children).filter(
      (el): el is HTMLElement => el !== root && el instanceof HTMLElement,
    )
    // Sample the actual postcard before DriveHome releases its focus and panel.
    const previous = document.activeElement as HTMLElement | null
    const arrival = root.parentElement?.querySelector('.drift__panel--arrival')
    const ticket = (arrival ?? previous?.closest('.drift__passing'))?.getBoundingClientRect()
    if (ticket && ticket.width && ticket.height) {
      const binding = root.querySelector<HTMLElement>('.islandBook__binding')!
      // Reveal the illustrated left page first. Uniform scaling keeps the type and artwork intact.
      const width = ticket.width / binding.offsetWidth
      const height = ticket.height / binding.offsetHeight
      const scale = Math.max(width, height)
      root.dataset.origin = arrival ? 'postcard' : 'passing'
      root.style.setProperty('--ticket-x', ticket.left - binding.offsetLeft + 'px')
      root.style.setProperty(
        '--ticket-y',
        ticket.top - binding.offsetTop + (ticket.height - binding.offsetHeight) / 2 + 'px',
      )
      root.style.setProperty('--ticket-scale', String(scale))
      root.style.setProperty('--ticket-right', (1 - width / scale) * 100 + '%')
      root.style.setProperty('--ticket-inset', (1 - height / scale) * 50 + '%')
    }
    background.forEach((el) => {
      el.inert = true
    })
    const oldBody = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const trap = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.isComposing || root.querySelector('[data-site-dialog]'))
        return
      if (event.key === 'Escape') {
        event.preventDefault()
        setClosing(true)
      }
      if (event.key !== 'Tab') return
      const buttons = Array.from(
        root.querySelectorAll<HTMLElement>(
          'button:not(:disabled), a[href], input:not(:disabled), textarea:not(:disabled), select, [tabindex="0"]',
        ),
      ).filter((button) => button.getClientRects().length && button.tabIndex !== -1)
      if (!buttons.length) return
      const first = buttons[0],
        last = buttons[buttons.length - 1]
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault()
        first.focus()
      }
    }
    document.addEventListener('keydown', trap)
    return () => {
      document.removeEventListener('keydown', trap)
      document.body.style.overflow = oldBody
      background.forEach((el) => {
        el.inert = false
      })
      requestAnimationFrame(() => {
        if (document.querySelector('.islandBook')) return
        if (previous?.isConnected && previous !== document.body)
          previous.focus({ preventScroll: true })
        else document.querySelector<HTMLElement>('.drift__canvas')?.focus({ preventScroll: true })
      })
    }
  }, [])

  useLayoutEffect(() => {
    setMenuOpen(false)
    const viewport = scroller.current!
    const index = turn.pages.length
    const positions = offsets.current
    const restore = turn.backward ? positions[index] || 0 : 0
    if (!turn.backward) positions.length = index
    viewport.focus({ preventScroll: true })
    viewport.scrollTop = restore
    // A lazy page or its article list can arrive after the paper has turned.
    let observer: ResizeObserver | undefined
    if (restore > viewport.scrollTop && typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(() => {
        viewport.scrollTop = restore
        if (viewport.scrollTop >= restore) observer?.disconnect()
      })
      observer.observe(viewport.firstElementChild!)
    }
    const stopRestoring = () => observer?.disconnect()
    viewport.addEventListener('wheel', stopRestoring)
    viewport.addEventListener('touchstart', stopRestoring)
    return () => {
      observer?.disconnect()
      viewport.removeEventListener('wheel', stopRestoring)
      viewport.removeEventListener('touchstart', stopRestoring)
    }
  }, [turn])

  return (
    <div
      ref={dialog}
      role="dialog"
      aria-modal="true"
      aria-label={'星夜随笔 · ' + title}
      className={'islandBook' + (closing ? ' is-closing' : '') + (menuOpen ? ' is-index-open' : '')}
      data-night={dark}
      data-station={station}
      data-page={route.name}
      onKeyDown={(e) => {
        if (e.key === 'Escape' && menuOpen) {
          e.preventDefault()
          setMenuOpen(false)
          dialog.current?.querySelector<HTMLButtonElement>('.islandBook__menu')?.focus()
        }
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) return close()
        if (
          e.defaultPrevented ||
          e.button !== 0 ||
          e.metaKey ||
          e.ctrlKey ||
          e.altKey ||
          e.shiftKey
        )
          return
        const link = (e.target as Element).closest<HTMLAnchorElement>('a[href]')
        if (!link || link.hasAttribute('download') || (link.target && link.target !== '_self'))
          return
        const url = new URL(link.href, window.location.href)
        if (
          url.origin !== location.origin ||
          url.pathname !== location.pathname ||
          !url.searchParams.has('page')
        )
          return
        const next = urlToRoute(url.search)
        if (next.name === 'admin' || next.name === 'editor' || next.name === '404') return
        e.preventDefault()
        if (next.name === 'home') close()
        else onNavigate(next)
      }}
    >
      <section className="islandBook__binding journal" onClickCapture={saveOffset}>
        <div className="islandBook__spread">
          <aside className="islandBook__index">
            <Button
              type="text"
              rootClassName="uiAction"
              className="islandBook__menu"
              aria-expanded={menuOpen}
              aria-controls="journal-directory"
              onClick={() => setMenuOpen(!menuOpen)}
            >
              {menuOpen ? (
                <CloseOutlined aria-hidden="true" />
              ) : (
                <UnorderedListOutlined aria-hidden="true" />
              )}
              {menuOpen ? '收起目录' : '目录'}
              <span>{title}</span>
              <em>Nº {chapter}</em>
            </Button>
            <div className="islandBook__serial">
              <span>
                <img src="/starlit-96.png" alt="" width="25" height="25" /> Starlit Notes
              </span>
              <span>Nº {chapter}</span>
            </div>
            <div
              className="islandBook__plate"
              key={station}
              data-opening={!turn.backward && !turn.pages.length}
              aria-hidden="true"
            >
              {station === 'notes' && <RouteLine />}
              <div className="chapterScenery">
                <i />
                <i />
                <i />
                <i />
                <i />
                <i />
              </div>
              <StationArt id={station} />
              <span className="islandBook__seal">
                <img src="/starlit-96.png" alt="" width="23" height="23" />
              </span>
            </div>
            <div className="islandBook__caption">
              <span>
                {route.name === 'notifications'
                  ? 'ISLAND MAIL'
                  : accountPage
                    ? 'ISLAND PASSPORT'
                    : stop.en}
              </span>
              <strong>{landmark}</strong>
            </div>
            <nav id="journal-directory" className="islandBook__tabs" aria-label="手记目录">
              {order
                .filter((id) => id !== 'guestbook' || enableGuestbook)
                .map((id) => {
                  const Icon = symbols[id]
                  const active = station === id && !accountPage
                  return (
                    <Button
                      type="text"
                      rootClassName="uiAction"
                      key={id}
                      aria-current={active ? 'page' : undefined}
                      onClick={() => open(id)}
                    >
                      <Icon aria-hidden="true" />
                      {labels[id]}
                      <RightOutlined aria-hidden="true" />
                    </Button>
                  )
                })}
            </nav>
            <span className="islandBook__signature">Starlit Notes · 星夜随笔</span>
          </aside>
          <div className="islandBook__paper" onPointerDown={() => setMenuOpen(false)}>
            <div className="islandBook__bar">
              {turn.pages.length > 0 ? (
                <Button
                  type="text"
                  rootClassName="uiAction"
                  className="islandBook__back"
                  onClick={onBack}
                >
                  <ArrowLeftOutlined aria-hidden="true" />
                  返回
                </Button>
              ) : route.name === 'article' ? (
                <Button
                  type="text"
                  rootClassName="uiAction"
                  className="islandBook__back"
                  onClick={() => open('notes')}
                >
                  <BookOutlined aria-hidden="true" />
                  书架
                </Button>
              ) : (
                <span className="islandBook__title">
                  <Symbol aria-hidden="true" />
                  {station === 'notes' ? '星夜随笔' : landmark}
                </span>
              )}
              <Button
                type="text"
                rootClassName="uiAction"
                className="islandBook__light"
                aria-label={dark ? '切换到白天' : '切换到夜晚'}
                onClick={() => {
                  setIslandDayCycle(false)
                  setTheme(dark ? 'light' : 'dark')
                }}
              >
                {dark ? <SunOutlined /> : <MoonOutlined />}
              </Button>
              <ModeSwitch onSwitch={onSwitch} />
              <Button
                type="text"
                rootClassName="uiAction"
                className="islandBook__close"
                aria-label="合上手记，返回小岛"
                onClick={close}
              >
                <CloseOutlined />
                合上
              </Button>
            </div>
            <div
              className="islandBook__scroll"
              ref={scroller}
              onScroll={saveOffset}
              tabIndex={0}
              role="region"
              aria-label={title + '内容'}
            >
              <div key={turn.pages.length} className="islandBook__page">
                <JournalContext.Provider
                  value={{ values: memory, backward: turn.backward, page: route.name }}
                >
                  {children}
                </JournalContext.Provider>
                <div aria-hidden="true" className="islandBook__folio">
                  ✦ &nbsp; {chapter} &nbsp; ✦
                </div>
              </div>
            </div>
          </div>
          <div
            key={turn.pages.length}
            aria-hidden="true"
            className={'islandBook__leaf' + (turn.backward ? ' is-back' : '')}
          >
            <div className="islandBook__sheet">
              <span>
                {station === 'notes' && <StationArt id={station} />}
                <Symbol aria-hidden="true" /> {stop.en}
              </span>
              <i>
                <CompassOutlined />
              </i>
            </div>
          </div>
        </div>
        <i className="islandBook__ribbon" aria-hidden="true" />
      </section>
      <div className="bot-host" ref={assistantHost} />
    </div>
  )
}
