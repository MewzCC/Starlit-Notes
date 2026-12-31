import { Button, Collapse, Modal, Select, Typography } from 'antd'
import { useEffect, useMemo, useRef, useState } from 'react'
import { dialogKeyboard, useDialogReturnFocus } from '../../components/dialogKeyboard'
import type { Route } from '../../types/route'
import type { User, ArticleSummary } from '../../types/api'
import { getBloggerProfile } from '../../api/user'
import { getGuestbookMessages } from '../../api/guestbook'
import { getArticles } from '../../api/article'
import { cachedHome, rememberHome } from '../../utils/homeFeed'
import { mediaURL, recoverImage } from '../../utils/media'
import { useSettingsStore } from '../../stores/settingsStore'
import {
  initialTelemetry,
  stations,
  travelStops,
  tokens,
  type DriveInput,
  type IslandSettings,
  type StationId,
} from './island'
import type { IslandEngine } from './engine'
import { chapters, chapterOrder, stationCard, stationSymbols, isExperiment } from './chapters'
import useStationPins from './useStationPins'
import useIslandEntrance from './useIslandEntrance'
import { prepareChapters } from './chapterLoaders'
import StationArt from './StationArt'
import DriveJoystick from './DriveJoystick'
import IslandMap from './IslandMap'
import FieldGuide from './FieldGuide'
import IslandClock from './IslandClock'
import useIslandClimate from './useIslandClimate'
import PhotoMode from './PhotoMode'
import { vehicleView, viewpoints } from './viewpoints'
import {
  ArrowRightOutlined,
  CarOutlined,
  CameraOutlined,
  CheckOutlined,
  MailOutlined,
  CompassOutlined,
  ControlOutlined,
  EnvironmentOutlined,
  MoonOutlined,
  PauseOutlined,
  PlayCircleOutlined,
  QuestionCircleOutlined,
  ReloadOutlined,
  SoundOutlined,
  SunOutlined,
  TeamOutlined,
  MutedOutlined,
  CloseOutlined,
  AimOutlined,
  HomeOutlined,
} from '@ant-design/icons'
import Flight from './Flight'
import '@fontsource-variable/outfit'
import '@fontsource-variable/fraunces/wght-italic.css'
import './drive-home.css'
import './island-hud.css'
import './flight.css'

type DriveHomeProps = {
  unread?: number
  onNavigate: (route: Route) => void
  reading?: boolean
  landOnLoad?: boolean
  onDarkChange?: (dark: boolean) => void
  onVisits?: (ids: StationId[]) => void
  mapRequest?: number
  overviewRequest?: number
}

export default function DriveHome({
  onNavigate,
  unread = 0,
  reading = false,
  landOnLoad = false,
  onDarkChange,
  onVisits,
  overviewRequest,
  mapRequest,
}: DriveHomeProps) {
  const climate = useIslandClimate()
  const skipFlight = useRef(landOnLoad)
  const [skipPending, setSkipPending] = useState(false)
  const [orbitVisible, setOrbitVisible] = useState(false)
  const canvasRef = useRef<HTMLCanvasElement>(null),
    engineRef = useRef<IslandEngine | null>(null)
  const keys = useRef(new Set<string>()),
    touch = useRef<DriveInput>({ throttle: 0, steer: 0, brake: false, boost: false })
  const [telemetry, setTelemetry] = useState(initialTelemetry)
  const [viewpoint, setViewpoint] = useState<number>()
  const [requestedDriving, setRequestedDriving] = useState(false),
    [overview, setOverview] = useState(true),
    [paused, setPaused] = useState(false)
  const [ready, setReady] = useState(false),
    [error, setError] = useState(''),
    [attempt, setAttempt] = useState(0)
  const [quality, setQuality] = useState<IslandSettings['quality']>('auto'),
    [sound, setSound] = useState(false)
  const [panel, setPanel] = useState<StationId | 'map' | 'wildlife' | null>(null),
    [help, setHelp] = useState(false)
  const [profile, setProfile] = useState<User | null>(null),
    [articles, setArticles] = useState<ArticleSummary[]>(cachedHome),
    [articleState, setArticleState] = useState<'loading' | 'ready' | 'error'>(
      articles.length ? 'ready' : 'loading',
    )
  const {
    theme,
    setTheme,
    islandDayCycle: dayCycle,
    setIslandDayCycle: setDayCycle,
    islandHour: fixedHour,
    islandBreeze: breeze,
    enableGuestbook,
    enableSocials,
  } = useSettingsStore()
  const [systemDark, setSystemDark] = useState(
    () => window.matchMedia('(prefers-color-scheme: dark)').matches,
  )
  const dark = theme === 'dark' || (theme === 'system' && systemDark)
  const sceneDark =
    (dayCycle || fixedHour !== undefined) && telemetry.daylight !== undefined
      ? telemetry.daylight < 0.4
      : dark
  const arriving = !error && (!ready || (telemetry.intro ?? 1) < 1)
  const driving = useIslandEntrance(canvasRef, arriving, Boolean(error), requestedDriving)
  const settings = useRef<IslandSettings>({
    dark,
    driving: requestedDriving,
    overview,
    paused,
    quality,
    sound,
  })
  settings.current = {
    unread,
    dark,
    driving: requestedDriving,
    overview,
    paused: paused || !!panel || help || reading || !!error,
    reading,
    quality,
    sound,
    dayCycle,
    realHour: climate.hour,
    weather: climate.weather,
    decoration: climate.holiday?.decoration,
    fixedHour,
    breeze,
    viewpoint,
    follow:
      viewpoint !== undefined ? telemetry.residents[viewpoint - viewpoints.length]?.id : undefined,
    enableGuestbook,
  }
  const [letters, setLetters] = useState<string[]>([])
  useEffect(() => {
    if (panel !== 'guestbook' || !enableGuestbook) return
    let active = true
    getGuestbookMessages(true)
      .then(({ data }) => {
        if (active && data.code === 200)
          setLetters(
            data.data
              .slice(0, 4)
              .map((m) => (m.user?.name || '访客') + ' · ' + m.content.slice(0, 60)),
          )
      })
      .catch(() => {
        if (active) setLetters([])
      })
    return () => {
      active = false
    }
  }, [panel, enableGuestbook])
  function openCamera() {
    setPaused(false)
    setViewpoint(requestedDriving ? vehicleView : 0)
  }
  useEffect(() => {
    if (!arriving && !error) return prepareChapters(enableGuestbook)
  }, [arriving, error, enableGuestbook])

  const { group, buttons, project } = useStationPins(
    driving,
    [
      arriving,
      unread,
      overview,
      telemetry.nearest,
      enableGuestbook,
      panel,
      help,
      reading,
      viewpoint,
    ].join('/'),
  )
  const actions = useRef({ setPanel, enableGuestbook, onNavigate })
  actions.current = { setPanel, enableGuestbook, onNavigate }
  useDialogReturnFocus(!!panel || help)
  const visibleStations = travelStops.filter((s) => s.id !== 'guestbook' || enableGuestbook)

  useEffect(() => {
    onDarkChange?.(sceneDark)
  }, [onDarkChange, sceneDark])
  useEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: dark)'),
      listener = (e: MediaQueryListEvent) => setSystemDark(e.matches)
    media.addEventListener('change', listener)
    let alive = true
    void getBloggerProfile(true)
      .then((r) => {
        if (alive && r.data.code === 200) setProfile(r.data.data)
      })
      .catch(() => undefined)
    void getArticles({ page: 1, pageSize: 20, feed: true }, true)
      .then((r) => {
        if (!alive) return
        if (r.data.code === 200) {
          rememberHome(r.data.data.list)
          setArticles(r.data.data.list)
          setArticleState('ready')
        } else setArticleState('error')
      })
      .catch(() => {
        if (alive) setArticleState('error')
      })
    return () => {
      alive = false
      media.removeEventListener('change', listener)
    }
  }, [])
  useEffect(() => {
    const controller = new AbortController()
    const canvas = canvasRef.current!
    let local: IslandEngine | null = null
    const onError = (event: Event) => {
      setRequestedDriving(false)
      setOverview(true)
      setPaused(false)
      setError((event as CustomEvent<string>).detail)
    }
    canvas.addEventListener('island-error', onError)
    void import('./launch')
      .then(({ createIslandEngine }) =>
        createIslandEngine(
          canvas,
          {
            getSettings: () => settings.current,
            getInput: () => {
              const k = keys.current
              return {
                throttle:
                  touch.current.throttle +
                  (k.has('KeyW') || k.has('ArrowUp') ? 1 : 0) -
                  (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0),
                steer:
                  touch.current.steer +
                  (k.has('KeyD') || k.has('ArrowRight') ? 1 : 0) -
                  (k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0),
                brake: touch.current.brake || k.has('Space'),
                boost: touch.current.boost || k.has('ShiftLeft') || k.has('ShiftRight'),
              }
            },
            onTelemetry: setTelemetry,
            shouldSkip: () => skipFlight.current,
            onOrbit: () => {
              if (!controller.signal.aborted) setOrbitVisible(true)
            },
            onProject: (id, x, y, first) => project(id, x, y, settings.current.driving, first),
            onMailbox: () => actions.current.onNavigate({ name: 'notifications' }),
            onStation: (id) => {
              if (id !== 'guestbook' || actions.current.enableGuestbook)
                actions.current.setPanel(id)
            },
            onReady: () => {
              if (controller.signal.aborted) return
              setReady(true)
            },
          },
          controller.signal,
        ),
      )
      .then((engine) => {
        if (controller.signal.aborted) {
          engine.dispose()
          return
        }
        local = engine
        engineRef.current = engine
        if (skipFlight.current) engine.skipIntro()
      })
      .catch((e) => {
        if (!controller.signal.aborted)
          setError(
            e instanceof Error
              ? `岛屿暂时无法启动：${e.message}`
              : '岛屿暂时无法启动，请使用文字导航。',
          )
      })
    return () => {
      controller.abort()
      local?.dispose()
      engineRef.current = null
      canvas.removeEventListener('island-error', onError)
    }
  }, [attempt, project])
  useEffect(() => {
    if (reading) return
    const controlled = [
      'KeyW',
      'KeyA',
      'KeyS',
      'KeyD',
      'ArrowUp',
      'ArrowDown',
      'ArrowLeft',
      'ArrowRight',
      'Space',
      'ShiftLeft',
      'ShiftRight',
    ]
    const down = (e: KeyboardEvent) => {
      if (settings.current.viewpoint !== undefined) {
        if (e.code === 'Escape') setViewpoint(undefined)
        return
      }
      if ((e.target as HTMLElement).closest('input,textarea,select,[contenteditable="true"]'))
        return
      if (e.code === 'Escape' && !e.defaultPrevented) {
        setPanel(null)
        setHelp(false)
        setPaused(false)
        return
      }
      if (
        e.code === 'KeyP' &&
        !e.repeat &&
        !e.metaKey &&
        !e.ctrlKey &&
        !e.altKey &&
        !arriving &&
        !error &&
        !settings.current.paused
      ) {
        e.preventDefault()
        setViewpoint(settings.current.driving ? vehicleView : 0)
        return
      }
      if (settings.current.paused || !settings.current.driving) return
      if (e.code === 'Space' && (e.target as HTMLElement).closest('button,a')) return
      if (controlled.includes(e.code) && settings.current.driving) {
        e.preventDefault()
        if (e.code !== 'Space' && (e.target as HTMLElement).closest('button,a'))
          canvasRef.current?.focus({ preventScroll: true })
        touch.current.brake = false
        keys.current.add(e.code)
        engineRef.current?.unlockSound()
      }
      if (e.repeat) return
      if (e.code === 'KeyE' && settings.current.driving) engineRef.current?.interact()
      if (e.code === 'KeyR') engineRef.current?.reset()
      if (e.code === 'KeyC') setOverview((value) => !value)
    }
    const up = (e: KeyboardEvent) => keys.current.delete(e.code)
    const clear = () => {
      keys.current.clear()
      touch.current = { throttle: 0, steer: 0, brake: false, boost: false }
    }
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    window.addEventListener('blur', clear)
    document.addEventListener('visibilitychange', clear)
    return () => {
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
      window.removeEventListener('blur', clear)
      document.removeEventListener('visibilitychange', clear)
    }
  }, [reading, arriving, error])
  useEffect(() => {
    if (reading || error) setViewpoint(undefined)
    if (reading) {
      setPanel(null)
      setHelp(false)
    }
    if (panel || paused || help || reading || viewpoint !== undefined) {
      keys.current.clear()
      touch.current = { throttle: 0, steer: 0, brake: false, boost: false }
    }
  }, [panel, paused, help, reading, viewpoint, error])
  const visitCount = telemetry.visited.length
  const previousVisits = useRef<StationId[]>([])
  useEffect(() => {
    if (
      visitCount === previousVisits.current.length &&
      previousVisits.current.every((id, i) => telemetry.visited[i] === id)
    )
      return
    previousVisits.current = telemetry.visited
    onVisits?.(telemetry.visited)
  }, [visitCount, telemetry.visited, onVisits])
  const leaveCar = () => {
    keys.current.clear()
    touch.current = { throttle: 0, steer: 0, brake: false, boost: false }
    setPaused(false)
    setRequestedDriving(false)
    setOverview(true)
    canvasRef.current?.focus({ preventScroll: true })
  }
  useEffect(() => {
    if (overviewRequest) {
      leaveCar()
      skipFlight.current = true
      engineRef.current?.skipIntro()
    }
  }, [overviewRequest])
  const previousMapRequest = useRef(mapRequest)
  useEffect(() => {
    if (mapRequest !== previousMapRequest.current) {
      previousMapRequest.current = mapRequest
      setPanel('map')
    }
  }, [mapRequest])
  const resumeDriving = () => {
    setPaused(false)
    canvasRef.current?.focus({ preventScroll: true })
  }
  const start = () => {
    setRequestedDriving(true)
    setOverview(false)
    setPaused(false)
    engineRef.current?.unlockSound()
    canvasRef.current?.focus()
  }
  const goStation = (id: StationId) => {
    if (id === 'guestbook' && !enableGuestbook) return
    if (engineRef.current && !error) engineRef.current.teleport(id)
    else setPanel(id)
  }
  const station = travelStops.find((s) => s.id === panel)
  const nearby = visibleStations.find((s) => s.id === telemetry.nearest)
  const name = profile?.name || 'Starlit Notes'
  const ArrivedIcon = station && stationSymbols[station.id]
  const PassingIcon = nearby && stationSymbols[nearby.id]
  const shelf = useMemo(() => {
    if (panel !== 'work') return articles
    const experiments = articles.filter(isExperiment)
    return experiments.length ? experiments : articles
  }, [articles, panel])
  const previewLines = useMemo(() => {
    if (!station) return []
    switch (station.id) {
      case 'home':
        return [
          `发现了 ${visitCount} 座地标`,
          `收集了 ${telemetry.collected} / ${tokens.length} 枚灵感碎片`,
          '打开印章册，看看下一站去哪里。',
        ]
      case 'about':
        return [
          profile?.bio || '灯塔亮起的时候，沿岸的路灯也会一起点亮。',
          '我把新文章放在书店，创作实验放在车库。',
          ...(enableGuestbook ? ['去邮局留一张明信片，我会看到你的留言。'] : []),
        ]
      case 'guestbook':
        return letters.length
          ? letters
          : ['欢迎来到海边邮局。', '写下旅途见闻，给这座小岛寄一张明信片。']
    }
    if (!shelf.length)
      return [
        station.description,
        articleState === 'error' ? '暂时无法连接书架，稍后再试。' : '正在整理新的故事与灵感。',
      ]
    switch (station.id) {
      case 'search':
        return [
          '试试这些关键词',
          ...Array.from(new Set(shelf.flatMap((a) => a.tags || [])))
            .slice(0, 4)
            .map((t) => '#' + t),
        ]
      case 'category': {
        const counts = new Map<string, number>()
        for (const { category } of shelf)
          if (category) counts.set(category, (counts.get(category) ?? 0) + 1)
        if (counts.size) return Array.from(counts, ([c, n]) => c + ' · ' + n + ' 篇')
        break
      }
      case 'tag': {
        const tags = [...new Set(shelf.flatMap((a) => a.tags || []))]
        if (tags.length) return tags.slice(0, 8).map((t) => '# ' + t)
        break
      }
      case 'archive':
        return shelf
          .slice(0, 5)
          .map((a) => [a.publishDate?.split('T')[0], a.title].filter(Boolean).join(' · '))
    }
    return shelf
      .slice(0, 4)
      .map((a) => [a.title, a.summary || a.publishDate].filter(Boolean).join(' · '))
  }, [
    shelf,
    station,
    profile,
    articleState,
    enableGuestbook,
    visitCount,
    telemetry.collected,
    letters,
  ])
  const close = () => {
    setPanel(null)
    setHelp(false)
  }
  return (
    <main
      data-festival={climate.holiday?.decoration}
      data-weather={climate.weather}
      data-switching={
        requestedDriving !== driving ? (requestedDriving ? 'drive' : 'home') : undefined
      }
      data-docking={(arriving && (telemetry.intro ?? 0) >= 0.976) || undefined}
      className={`drift${viewpoint !== undefined ? ' drift--photo' : ''}${arriving ? ' drift--arriving' : ''}${error ? ' drift--offline' : ''}${driving ? ' drift--driving' : ''}${nearby ? ' drift--nearby' : ''}${sceneDark ? ' drift--night' : ' drift--day'}`}
    >
      <canvas
        key={attempt}
        data-x={telemetry.x.toFixed(3)}
        data-y={telemetry.y.toFixed(3)}
        data-z={telemetry.z.toFixed(3)}
        data-yaw={telemetry.yaw.toFixed(3)}
        data-speed={telemetry.speed}
        data-fps={telemetry.fps}
        data-hits={telemetry.hits}
        className="drift__canvas"
        ref={canvasRef}
        tabIndex={arriving || error ? -1 : 0}
        aria-label="可驾驶的星夜随笔 3D 场景，WASD 或方向键驾驶，E 进入站点，R 重置，C 切换镜头，P 打开取景器"
      />
      {!ready && !orbitVisible && !error && !reading && (
        <img
          className="drift__poster"
          alt=""
          src={mediaURL(dark ? '/notes/1.webp' : '/notes/5.webp')}
          onError={(e) => recoverImage(e.currentTarget, dark ? '/notes/1.webp' : '/notes/5.webp')}
        />
      )}
      {!error && <div className="drift__vignette" aria-hidden="true" />}
      {arriving && (
        <Flight
          name={name}
          bio={profile?.bio}
          ready={ready}
          orbitVisible={orbitVisible}
          skipPending={skipPending}
          progress={telemetry.intro ?? 0}
          onSkip={() => {
            skipFlight.current = true
            setSkipPending(true)
            engineRef.current?.skipIntro()
          }}
        />
      )}
      {!error && (
        <div className="drift__tools">
          <Button
            type="text"
            rootClassName="uiAction"
            onClick={() => {
              setDayCycle(false)
              setTheme(sceneDark ? 'light' : 'dark')
            }}
            aria-label={sceneDark ? '切换到白天' : '切换到夜晚'}
          >
            {sceneDark ? <SunOutlined /> : <MoonOutlined />}
          </Button>
          <Button
            type="text"
            rootClassName="uiAction"
            aria-label={sound ? '关闭声音' : '开启声音'}
            aria-pressed={sound}
            onClick={() => {
              setSound((v) => !v)
              if (!sound) setTimeout(() => engineRef.current?.unlockSound(), 0)
            }}
          >
            {sound ? <SoundOutlined /> : <MutedOutlined />}
          </Button>
          {!arriving && (
            <Button
              type="text"
              rootClassName="uiAction"
              aria-label="打开取景器"
              aria-keyshortcuts="P"
              title="海岛取景（P）"
              onClick={openCamera}
            >
              <CameraOutlined />
            </Button>
          )}
          <Button
            type="text"
            rootClassName="uiAction"
            aria-label="打开操作说明"
            onClick={() => setHelp(true)}
          >
            <QuestionCircleOutlined />
          </Button>
        </div>
      )}
      {!arriving && !error && viewpoint === undefined && (
        <IslandClock
          climate={climate}
          hour={telemetry.hour ?? 12}
          dark={sceneDark}
          onCamera={openCamera}
        />
      )}
      {viewpoint !== undefined && (
        <PhotoMode
          index={viewpoint}
          hour={telemetry.hour ?? 12}
          subjects={telemetry.residents}
          onChange={setViewpoint}
          onExit={() => setViewpoint(undefined)}
          onCapture={() => engineRef.current!.capture()}
        />
      )}
      {!driving && !arriving && !error && (
        <section className="drift__welcome">
          <div className="drift__eyebrow">
            <span /> {name} 的个人主页
          </div>
          <h1>
            <span className="drift__title-line">欢迎来到</span>
            <br />
            <span className="drift__title-line">
              <em>星夜随笔</em>
              <span>。</span>
            </span>
          </h1>
          <p>{profile?.bio || '在书店读文章，在车库看创作。想认识我，就去灯塔看看。'}</p>
          <div className="drift__welcome-actions">
            <Button
              type="text"
              rootClassName="uiAction"
              className="drift__primary"
              onClick={start}
              disabled={!ready}
            >
              <CarOutlined aria-hidden="true" />
              出发，环岛兜风
              <ArrowRightOutlined aria-hidden="true" />
            </Button>
          </div>
        </section>
      )}
      {driving && !nearby && (
        <div className="drift__journey">
          <span className="drift__eyebrow">ON THE ROAD</span>
          <strong>今天，去哪里？</strong>
          <span>
            {telemetry.visited.filter((id) => id !== 'guestbook' || enableGuestbook).length} /{' '}
            {visibleStations.length} 个站点已发现
          </span>
        </div>
      )}
      {driving && nearby && !error && !panel && !help && (
        <aside
          key={nearby.id}
          className="drift__passing"
          data-station={nearby.id}
          aria-label="路过站点提示"
          style={{ '--station-color': nearby.color } as React.CSSProperties}
        >
          <div className="drift__passing-content">
            <span className="drift__arrival-label">
              ✦ 发现一处停靠点 / 0{chapterOrder.indexOf(nearby.id) + 1}
            </span>
            <StationArt id={nearby.id} />
            <small>{nearby.en}</small>
            <strong>{nearby.name}</strong>
            <p>{nearby.description}</p>
            <Button
              type="text"
              rootClassName="uiAction"
              onClick={() => {
                engineRef.current?.readHere()
                onNavigate(chapters[nearby.id])
              }}
            >
              {PassingIcon && <PassingIcon aria-hidden="true" />} {stationCard[nearby.id].action}
            </Button>
            <span className="drift__parking-note">减速驶入光圈 · 停稳自动展开</span>
          </div>
        </aside>
      )}
      {error && (
        <section className="drift__offline">
          <div className="drift__error" role="alert">
            <strong>换一种方式逛逛小岛</strong>
            <p>3D 场景暂时无法显示。选择一座地标，照样可以打开明信片。</p>
            <Collapse
              ghost
              items={[{ key: 'content', label: <>查看原因</>, children: <>{error}</> }]}
            />
            <Button
              type="text"
              rootClassName="uiAction"
              onClick={() => {
                leaveCar()
                setTelemetry(initialTelemetry)
                setError('')
                setReady(false)
                setOrbitVisible(false)
                setSkipPending(false)
                setAttempt((a) => a + 1)
              }}
            >
              <ReloadOutlined /> 重新加载 3D
            </Button>
            <Button type="text" rootClassName="uiAction" onClick={() => setPanel('map')}>
              打开文字导航
            </Button>
          </div>
          <nav aria-label="岛屿站点" className="drift__offline-grid">
            {chapterOrder.map((id) => {
              const stop = visibleStations.find((s) => s.id === id)
              return (
                stop && (
                  <Button
                    type="text"
                    rootClassName="uiAction"
                    key={id}
                    aria-label={'前往' + stop.name}
                    onClick={() => goStation(id)}
                  >
                    <StationArt id={id} />
                    <strong>{stop.name.split(' / ')[0]}</strong>
                    <span>{stationCard[id].action}</span>
                  </Button>
                )
              )
            })}
          </nav>
        </section>
      )}
      {!arriving && !error && (
        <nav className="drift__destinations" ref={group} aria-label="岛屿站点">
          {visibleStations.map((s) => {
            const extra = !stations.some((main) => main.id === s.id)
            const Symbol = stationSymbols[s.id]
            const visited = telemetry.visited.includes(s.id)
            return (
              <Button
                type="text"
                rootClassName="uiAction"
                key={s.id}
                ref={(el) => {
                  buttons.current[s.id] = el
                }}
                data-station={s.id}
                data-minor={(extra && !driving) || undefined}
                onClick={() => goStation(s.id)}
                aria-label={`前往${s.name}`}
                title={s.name}
                style={{ '--station-color': s.color } as React.CSSProperties}
              >
                <span className="drift__station-icon">
                  {visited && (!extra || driving) ? <CheckOutlined /> : <Symbol />}
                </span>
                <strong>{s.name.split(' / ')[1]}</strong>
              </Button>
            )
          })}
          <Button
            type="text"
            rootClassName="uiAction"
            ref={(el) => {
              buttons.current.mailbox = el
            }}
            data-station="mailbox"
            className="drift__mailbox"
            data-unread={unread > 0}
            aria-label={unread ? '打开消息中心，' + unread + ' 条未读' : '打开消息中心'}
            onClick={() => onNavigate({ name: 'notifications' })}
          >
            <span className="drift__station-icon">
              <MailOutlined />
            </span>
            <strong>信箱</strong>
            {unread > 0 && <b>{unread > 99 ? '99+' : unread}</b>}
          </Button>
        </nav>
      )}
      {!arriving && !error && (
        <div className="drift__map">
          <Button
            type="text"
            rootClassName="uiAction"
            className="drift__map-open"
            aria-label="打开岛屿地图"
            onClick={() => setPanel('map')}
          >
            {driving ? (
              <IslandMap telemetry={telemetry} stations={visibleStations} />
            ) : (
              <CompassOutlined />
            )}
            <span className="drift__map-caption">
              {driving ? (
                <>
                  ✦{' '}
                  <b>
                    {telemetry.collected}/{tokens.length}
                  </b>
                </>
              ) : (
                '岛屿地图'
              )}
            </span>
          </Button>
          <Button
            type="text"
            rootClassName="uiAction"
            className="drift__wildlife-link"
            onClick={() => setPanel('wildlife')}
          >
            <TeamOutlined aria-hidden="true" /> 岛民图鉴
          </Button>
        </div>
      )}
      {driving && telemetry.lastHit && !panel && !help && (
        <div className="drift__hit-toast" role="status" key={`${telemetry.hits}`}>
          <span>✧</span>
          <div>
            <strong>
              {telemetry.lastHit.name}{' '}
              {telemetry.lastHit.hp === 0 ? '暂时休息啦' : '被撞得晃了一下'}
            </strong>
            <small>
              −{telemetry.lastHit.damage} HP · 当前 {telemetry.lastHit.hp}/100
            </small>
          </div>
          <b>POW!</b>
        </div>
      )}
      {driving && (
        <>
          <div className="drift__speed">
            <strong>{telemetry.speed.toString().padStart(2, '0')}</strong>
            <span>KM / H</span>
            <div>
              <i style={{ width: `${Math.min(100, (telemetry.speed / 61) * 100)}%` }} />
            </div>
          </div>
          {telemetry.collected === tokens.length && (
            <div className="drift__achievement" role="status">
              ✦ 全部灵感已收集，愿你的旅途充满好奇。
            </div>
          )}
          <DriveJoystick
            disabled={!requestedDriving || paused || !!panel || help || reading}
            onInput={(input) => {
              touch.current = input
              if (input.throttle || input.steer) engineRef.current?.unlockSound()
            }}
          />
        </>
      )}
      {!arriving && !error && (
        <footer className="drift__dashboard">
          <div className="drift__controls-note">
            {driving ? (
              <>
                <kbd>WASD</kbd> 驾驶 <kbd>空格</kbd> 刹车 <kbd>E</kbd> 停靠
              </>
            ) : (
              <>
                <ControlOutlined /> 拖动旋转 · 滚轮缩放 · 点击地标探索
              </>
            )}
          </div>
          {driving && (
            <div className="drift__dashboard-actions">
              <Button
                type="text"
                rootClassName="uiAction"
                onClick={() => (paused ? resumeDriving() : setPaused(true))}
                aria-label={paused ? '继续驾驶' : '暂停驾驶'}
              >
                {paused ? <PlayCircleOutlined /> : <PauseOutlined />}
              </Button>
              <Button
                type="text"
                rootClassName="uiAction"
                aria-label={overview ? '切换到跟车镜头' : '切换到全岛镜头'}
                onClick={() => setOverview((v) => !v)}
              >
                <AimOutlined />
                {overview ? '跟车' : '全岛'}
              </Button>
              <Button
                type="text"
                rootClassName="uiAction"
                onClick={() => engineRef.current?.reset()}
                aria-label="回到出发点"
              >
                <ReloadOutlined />
                复位
              </Button>
              <Button
                type="text"
                rootClassName="uiAction"
                onClick={() => setPanel('map')}
                aria-label="目录 ☰"
              >
                <EnvironmentOutlined />
                目录
              </Button>
              <Button
                type="text"
                rootClassName="uiAction"
                onClick={leaveCar}
                aria-label="结束驾驶，返回岛屿主页"
              >
                <HomeOutlined />
                下车
              </Button>
            </div>
          )}
        </footer>
      )}
      {paused && !panel && !help && (
        <div className="drift__pause">
          <strong>停一下，也很好。</strong>
          <Button
            type="text"
            rootClassName="uiAction"
            className="drift__primary"
            onClick={resumeDriving}
          >
            继续旅程 ▶
          </Button>
        </div>
      )}
      {(panel || help) && (
        <Modal
          key={help ? 'help' : panel}
          open
          getContainer={false}
          title={
            help ? '驾驶帮助' : panel === 'wildlife' ? '岛民图鉴' : (station?.name ?? '岛屿地图')
          }
          classNames={{
            header: 'uiDialogLabel',
            wrapper:
              station && !help
                ? 'drift__modal-shade drift__modal-shade--arrival'
                : 'drift__modal-shade',
          }}
          className="drift__panelFrame"
          wrapProps={dialogKeyboard(close)}
          width="100%"
          footer={null}
          closable={false}
          styles={{ mask: { background: 'transparent', backdropFilter: 'none' } }}
          maskTransitionName=""
          transitionName=""
          onCancel={close}
        >
          <section
            className={`drift__panel${station && !help ? ' drift__panel--arrival' : ''}`}
            data-station={help ? undefined : station?.id}
            data-guide={(panel === 'wildlife' && !help) || undefined}
            style={
              station ? ({ '--station-color': station.color } as React.CSSProperties) : undefined
            }
          >
            <div className="drift__panel-scroll">
              <Button
                type="text"
                rootClassName="uiAction"
                className="drift__close"
                onClick={close}
                aria-label="关闭面板"
              >
                <CloseOutlined />
              </Button>
              <div className="drift__panel-content">
                {station && !help && (
                  <Button
                    type="text"
                    rootClassName="uiAction"
                    className="drift__arrival-header"
                    onClick={() => onNavigate(chapters[station.id])}
                    aria-label={'翻开' + station.name.split(' / ')[1] + '明信片'}
                  >
                    <span className="drift__arrival-label">
                      STARLIT NOTES / 到站明信片 · 0{chapterOrder.indexOf(station.id) + 1}
                    </span>
                    <StationArt id={station.id} />
                    <span className="drift__arrival-stamp">
                      {station.name.split(' / ')[0]}印记
                      <br />
                      BON VOYAGE
                    </span>
                    <span className="drift__unfold">
                      {ArrivedIcon && <ArrivedIcon />}
                      {stationCard[station.id].action}
                      <ArrowRightOutlined />
                    </span>
                  </Button>
                )}
                <div className="drift__eyebrow">
                  {help
                    ? 'DRIVING MANUAL'
                    : panel === 'wildlife'
                      ? 'MEET THE LOCALS'
                      : station?.en || 'YOUR ISLAND GUIDE'}
                </div>
                <h2 id="drift-panel-title">
                  {help ? (
                    '开车，也别忘了看风景。'
                  ) : panel === 'wildlife' ? (
                    '岛民图鉴'
                  ) : station ? (
                    <Button
                      type="text"
                      rootClassName="uiAction"
                      className="drift__station-title"
                      onClick={() => onNavigate(chapters[station.id])}
                    >
                      {station.name}
                    </Button>
                  ) : (
                    '岛屿地图'
                  )}
                </h2>
                {help ? (
                  <>
                    <p>
                      开到地标下，点旅行票就能翻开手记。也可以在光圈中停稳，或按 E
                      查看明信片。合上手记后，从原地继续驾驶。
                    </p>
                    <dl className="drift__manual">
                      <div>
                        <dt>WASD / 方向键</dt>
                        <dd>W 前进，A 左转，D 右转；S 前进时减速，停下后倒车</dd>
                      </div>
                      <div>
                        <dt>SPACE / SHIFT</dt>
                        <dd>空格刹车 / Shift 加速</dd>
                      </div>
                      <div>
                        <dt>E / R / C</dt>
                        <dd>停靠站点 / 回到起点 / 切换镜头</dd>
                      </div>
                      <div>
                        <dt>触屏摇杆</dt>
                        <dd>上推前进，下推减速 / 倒车，左右转向；推满向上加速，松手刹车</dd>
                      </div>
                      <div>
                        <dt>鼠标拖动 / 滚轮</dt>
                        <dd>全岛镜头旋转 / 缩放</dd>
                      </div>
                    </dl>
                    <label className="drift__quality">
                      画面质量
                      <Select
                        className="uiSelect"
                        aria-label="画面质量"
                        value={quality}
                        onChange={(value: string) => setQuality(value as IslandSettings['quality'])}
                        options={[
                          { value: 'auto', label: '自动适应设备' },
                          { value: 'high', label: '高画质' },
                          { value: 'low', label: '节能模式' },
                        ]}
                      />
                    </label>
                    <p className="drift__fine-print">
                      点时钟固定或恢复昼夜，旁边的滑杆可调时间和海风。点相机或按 P
                      取景，方向键切换机位，H 隐藏工具，Esc 退出。
                    </p>
                  </>
                ) : panel === 'wildlife' ? (
                  <FieldGuide
                    residents={telemetry.residents}
                    onPhoto={(id) => {
                      const index = telemetry.residents.findIndex((r) => r.id === id)
                      setViewpoint(index < 0 ? vehicleView : viewpoints.length + index)
                      setPaused(false)
                      close()
                    }}
                    onVisit={(id) => {
                      engineRef.current?.visitResident(id)
                      close()
                      start()
                    }}
                  />
                ) : panel === 'map' ? (
                  <>
                    <p>点选地图上的站点，直接停靠。</p>
                    <div className="drift__atlas">
                      <IslandMap
                        telemetry={telemetry}
                        stations={visibleStations}
                        onTravel={goStation}
                      />
                      <span>
                        双环线 · {visibleStations.length} 个站点 · 已收集 {telemetry.collected}/
                        {tokens.length} 枚灵感碎片
                      </span>
                    </div>
                    <div className="drift__directory">
                      {visibleStations.map((s) => {
                        const Icon = stationSymbols[s.id]
                        return (
                          <Button
                            type="text"
                            rootClassName="uiAction"
                            key={s.id}
                            onClick={() => goStation(s.id)}
                            style={{ '--station-color': s.color } as React.CSSProperties}
                          >
                            <span className="drift__station-icon">
                              <Icon aria-hidden="true" />
                            </span>
                            <strong>{s.name}</strong>
                            <ArrowRightOutlined aria-hidden="true" />
                          </Button>
                        )
                      })}
                    </div>
                    <div className="drift__atlas-actions">
                      {!error && (
                        <Button
                          type="text"
                          rootClassName="uiAction"
                          className="drift__wildlife-link"
                          onClick={() => setPanel('wildlife')}
                        >
                          <TeamOutlined aria-hidden="true" /> 岛民图鉴
                        </Button>
                      )}
                      {!driving && !error && (
                        <Button
                          type="text"
                          rootClassName="uiAction"
                          className="drift__primary"
                          onClick={() => {
                            close()
                            start()
                          }}
                          disabled={!ready || !!error}
                        >
                          <CarOutlined aria-hidden="true" /> 开始驾驶
                        </Button>
                      )}
                    </div>
                  </>
                ) : (
                  <>
                    <p>{station?.description}</p>
                    <div
                      className="drift__preview"
                      tabIndex={0}
                      aria-label="滚动内容预览，悬停或聚焦暂停"
                    >
                      <div className="drift__preview-heading">
                        <span>✦ {station && stationCard[station.id].preview}</span>
                        <small>悬停或轻触暂停</small>
                      </div>
                      <div className="drift__preview-window">
                        <div className="drift__preview-reel">
                          {[false, true].map((duplicate) => (
                            <div key={String(duplicate)} aria-hidden={duplicate || undefined}>
                              {previewLines.map((line, i) => (
                                <p key={i}>
                                  <span>0{i + 1}</span>
                                  {line}
                                </p>
                              ))}
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                    {panel === 'about' && (
                      <div className="drift__profile">
                        <span>
                          <img src={profile?.avatar || '/starlit-180.png'} alt={name} />
                        </span>
                        <div>
                          <strong>你好，我是 {name}。</strong>
                          <p>
                            {profile?.bio || '喜欢创造，喜欢探索。把这座小岛，当成我们认识的起点。'}
                          </p>
                        </div>
                      </div>
                    )}
                    {(panel === 'notes' || panel === 'work') && (
                      <div className="drift__article-list">
                        {articleState === 'loading' ? (
                          <p role="status">正在取回岛上的笔记…</p>
                        ) : articleState === 'error' ? (
                          <p>文章暂时无法连接。你仍可继续探索小岛，或进入归档查看。</p>
                        ) : shelf.length === 0 ? (
                          <p>书架正在整理，下一篇故事很快到来。</p>
                        ) : (
                          shelf.slice(0, 6).map((a, i) => (
                            <Button
                              type="text"
                              rootClassName="uiAction"
                              key={a.id}
                              data-pinned={(panel === 'notes' && a.pinned) || undefined}
                              onClick={() => onNavigate({ name: 'article', params: { id: a.id } })}
                            >
                              <span>{panel === 'notes' && a.pinned ? '置顶' : '0' + (i + 1)}</span>
                              <div>
                                <strong>{a.title}</strong>
                                <small>{a.summary || a.publishDate}</small>
                              </div>
                              <b>↗</b>
                            </Button>
                          ))
                        )}
                      </div>
                    )}
                    {panel === 'guestbook' && enableGuestbook && (
                      <div className="drift__postcard">
                        <span>HELLO FROM STARLIT NOTES</span>
                        <p>
                          路过，停留，
                          <br />
                          留下一点回声。
                        </p>
                        <i>✉</i>
                      </div>
                    )}
                    {station && (
                      <Button
                        type="text"
                        rootClassName="uiAction"
                        className="drift__primary"
                        onClick={() => onNavigate(chapters[station.id])}
                      >
                        {stationCard[station.id].open} <ArrowRightOutlined />
                      </Button>
                    )}
                    {panel === 'about' && enableSocials && profile?.socials && (
                      <div className="drift__socials">
                        {Object.entries(profile.socials)
                          .filter(([, url]) => url)
                          .map(([key, url]) => {
                            const href = key === 'email' ? `mailto:${url}` : url
                            return /^(https?:\/\/|mailto:)/i.test(href) ? (
                              <Typography.Link
                                key={key}
                                href={href}
                                target="_blank"
                                rel="noreferrer"
                              >
                                {key} ↗
                              </Typography.Link>
                            ) : null
                          })}
                      </div>
                    )}
                  </>
                )}
              </div>
            </div>
          </section>
        </Modal>
      )}
    </main>
  )
}
