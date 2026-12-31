import SiteDialog from '../../components/SiteDialog'
import { Button, Checkbox, Progress } from 'antd'
import { useEffect, useState, useRef, useCallback } from 'react'
import {
  BookOutlined,
  CalendarOutlined,
  FolderOutlined,
  ClockCircleOutlined,
  HistoryOutlined,
  StarOutlined,
  ArrowRightOutlined,
  SettingOutlined,
} from '@ant-design/icons'
import MarkShelf from '../Marks/MarkShelf'
import FolderDialog from './FolderDialog'
import ReadingCalendar from './ReadingCalendar'
import type { FolderList } from '../../api/reading'
import { readingAPI, readingSession, demoReading, type ReadingSettings } from '../../api/reading'
import { useReadingStore, type ReadingEntry } from '../../stores/readingStore'
import { discardPending, waitForSaves, retryDetached, unsyncedIds } from '../Article/readingSync'
import { noteCover } from '../../utils/noteCover'
import { previewSources, recoverImage } from '../../utils/media'
import { readingTabs, type ReadingTab, type Route } from '../../types/route'
import './reading-shelf.css'

const tabs = {
  history: ['阅读历史', HistoryOutlined],
  later: ['稍后再读', ClockCircleOutlined],
  favorites: ['我的收藏', StarOutlined],
  marks: ['书签与笔记', BookOutlined],
  calendar: ['阅读日历', CalendarOutlined],
} as const satisfies Record<ReadingTab, unknown>
type Props = {
  tab: ReadingTab
  owner: string | null
  onNavigate: (route: Route) => void
  island: boolean
}
type Action = { kind: 'pause' | 'clear' } | { kind: 'delete' | 'unfavorite'; item: ReadingEntry }
type List = {
  items: ReadingEntry[]
  nextCursor: string
  settings?: ReadingSettings
  last?: ReadingEntry
  folders?: FolderList
}

export default function ReadingShelf({ tab, owner, onNavigate, island }: Props) {
  const temp = useReadingStore((s) => s.entries)
  const [page, setPage] = useState<List>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [version, reload] = useState(0)
  const [action, confirm] = useState<Action>()
  const [alsoClear, setAlsoClear] = useState(false)
  const [managing, setManaging] = useState(false)
  const [unsynced, setUnsynced] = useState<string[]>([])
  const deferredRefresh = useRef(false)
  const generation = useRef(0)
  const back = useRef(useReadingStore.getState().shelfReturn)
  const loaded = useRef(back.current?.tab === tab ? back.current.count : 0)
  const [folder, setFolder] = useState((back.current?.tab === tab && back.current.folder) || 'all')
  const [day, setDay] = useState((back.current?.tab === tab && back.current.day) || '')
  const [organize, setOrganize] = useState<ReadingEntry | 'manage'>()
  const calendar = tab === 'calendar'
  const favorites = tab === 'favorites'
  const selectDay = useCallback(
    (date: string) => {
      if (day === date) return
      loaded.current = 0
      setBusy(false)
      setPage(undefined)
      setDay(date)
    },
    [day],
  )
  function chooseFolder(id: string) {
    if (id === folder) return
    loaded.current = 0
    setPage(undefined)
    setFolder(id)
  }
  const history = tab === 'history'
  const settings = page?.settings
  const temporary = settings?.mode === 'unset'
  const items = temporary ? temp : (page?.items ?? [])
  const last = temporary ? temp.find((e) => e.progress !== 100) : page?.last
  const refresh = () => reload((v) => v + 1)

  const fetchPage = useCallback(
    async function fetchPage(cursor = ''): Promise<List> {
      if (tab === 'marks') return { items: [], nextCursor: '' }
      if (!cursor) {
        const signal = readingSession()
        if (tab === 'history') retryDetached()
        await waitForSaves()
        signal.throwIfAborted()
      }
      if (tab === 'calendar') return readingAPI.day(day, cursor)
      if (tab === 'favorites') {
        const [data, folders] = await Promise.all([
          readingAPI.favorites(folder, cursor),
          cursor ? undefined : readingAPI.folders(),
        ])
        return { ...data, folders }
      }
      if (cursor || tab === 'later') return readingAPI.list(tab, cursor)
      const prefs = await readingAPI.settings()
      if (prefs.mode === 'unset') return { settings: prefs, items: [], nextCursor: '' }
      const [result, recent] = await Promise.all([
        readingAPI.list('history'),
        prefs.mode === 'enabled' ? readingAPI.list('history', '', true) : undefined,
      ])
      return { ...result, settings: prefs, last: recent?.items[0] }
    },
    [tab, folder, day],
  )

  useEffect(() => {
    if (!owner || tab === 'marks' || (calendar && !day)) return
    const seq = ++generation.current
    const signal = readingSession()
    const valid = () => seq === generation.current && !signal.aborted
    setBusy(true)
    setError('')
    async function load() {
      let data = await fetchPage()
      while (valid() && data.nextCursor && data.items.length < loaded.current) {
        const extra = await fetchPage(data.nextCursor)
        if (!extra.items.length) break
        data = { ...data, items: [...data.items, ...extra.items], nextCursor: extra.nextCursor }
      }
      return data
    }
    load()
      .then((data) => {
        if (valid()) {
          if (data.settings && data.settings.mode !== 'unset') useReadingStore.getState().remove()
          setPage(data)
          setUnsynced(unsyncedIds())
          const saved = back.current
          if (saved) {
            back.current = undefined
            useReadingStore.setState({ shelfReturn: undefined })
            if (!island && saved.tab === tab && saved.top)
              requestAnimationFrame(() => {
                if (valid()) window.scrollTo(0, saved.top)
              })
          }
        }
      })
      .catch((e) => {
        if (valid()) {
          if (e?.status === 404 && favorites && folder !== 'all') {
            setFolder('all')
            return
          }
          setPage(undefined)
          setError('书架加载失败')
        }
      })
      .finally(() => {
        if (valid()) setBusy(false)
      })
    return () => {
      generation.current = seq + 1
    }
  }, [owner, fetchPage, version, island, tab, calendar, day, favorites, folder])

  useEffect(() => {
    if (!owner || tab === 'marks') return
    const visible = () => {
      if (document.hidden) return
      if (action || organize || busy) deferredRefresh.current = true
      else {
        deferredRefresh.current = false
        reload((v) => v + 1)
      }
    }
    if (deferredRefresh.current) visible()
    document.addEventListener('visibilitychange', visible)
    window.addEventListener('online', visible)
    return () => {
      document.removeEventListener('visibilitychange', visible)
      window.removeEventListener('online', visible)
    }
  }, [owner, tab, action, organize, busy])

  async function execute(task: () => Promise<void>, reset = true) {
    const seq = generation.current
    setBusy(true)
    setError('')
    try {
      await task()
      if (reset && seq === generation.current) {
        confirm(undefined)
        refresh()
      }
    } catch (e) {
      if (seq === generation.current) {
        confirm(undefined)
        setError(
          (e as { status?: number }).status === 409
            ? '阅读记录已变化，请刷新后重试'
            : '操作未完成，请刷新重试',
        )
      }
    } finally {
      if (seq === generation.current) setBusy(false)
    }
  }
  function more() {
    if (!page) return
    const seq = generation.current
    void execute(async () => {
      const data = await fetchPage(page.nextCursor)
      if (seq === generation.current) {
        loaded.current = page.items.length + data.items.length
        setPage({
          ...page,
          nextCursor: data.nextCursor,
          items: [
            ...page.items,
            ...data.items.filter((e) => !page.items.some((old) => old.id === e.id)),
          ],
        })
      }
    }, false)
  }
  function apply(a?: Action) {
    void execute(async () => {
      if (a?.kind === 'unfavorite') {
        setOrganize(undefined)
        await readingAPI.unfavorite(a.item.id)
        return
      }
      if (!settings) return
      if (!a || a.kind === 'pause') {
        await readingAPI.change(settings.epoch, a ? 'paused' : 'enabled', !!a && alsoClear)
        useReadingStore.getState().clear()
      } else {
        const id = a.kind === 'delete' ? a.item.id : undefined
        if (!temporary) await readingAPI.remove(settings.epoch, id)
        useReadingStore.getState().remove(id)
      }
      discardPending()
    })
  }
  function open(entry: ReadingEntry) {
    useReadingStore.setState({
      resume: history || calendar ? entry.id : null,
      shelfReturn: { tab, count: items.length, top: window.scrollY, folder, day },
    })
    onNavigate({ name: 'article', params: { id: entry.id } })
  }
  const empty = calendar
    ? '当天没有阅读记录'
    : favorites && folder !== 'all'
      ? '这个分组还没有文章'
      : tab === 'history'
        ? '还没有阅读记录'
        : tab === 'later'
          ? '暂时没有待读文章'
          : '还没有收藏的文章'
  return (
    <main className="journalMain readingShelf">
      <div className="shelfTitle">
        <h1>阅读书架</h1>
        {history && owner && settings && (
          <Button
            type="text"
            rootClassName="uiAction"
            aria-expanded={managing}
            className="shelfAction"
            onClick={() => {
              setManaging(!managing)
              confirm(undefined)
            }}
          >
            <SettingOutlined />
            记录设置
          </Button>
        )}
      </div>
      <nav
        aria-label="阅读书架"
        ref={(el) => {
          if (el && el.scrollWidth > el.clientWidth) {
            const current = el.querySelector<HTMLElement>('[aria-current]')
            if (current) el.scrollLeft = current.offsetLeft - el.offsetLeft - 8
          }
        }}
      >
        {readingTabs.map((k) => {
          const [title, Icon] = tabs[k]
          return (
            <Button
              type="text"
              rootClassName="uiAction"
              key={k}
              aria-current={tab === k ? 'page' : undefined}
              onClick={() => {
                if (k !== tab) onNavigate({ name: 'user', params: { tab: k } })
              }}
            >
              <Icon />
              {title}
            </Button>
          )
        })}
      </nav>
      {demoReading && <p className="journalSub">演示书架仅在本页生效，刷新后重置。</p>}
      {owner && tab === 'marks' && <MarkShelf onNavigate={onNavigate} island={island} />}
      {owner && calendar && (
        <>
          <ReadingCalendar date={day} select={selectDay} version={version} />
          {day && (
            <div className="calendarTitle">
              <strong>{day.slice(5).replace('-', ' 月 ')} 日</strong>
              <span>当日阅读 · 显示当前进度</span>
            </div>
          )}
        </>
      )}
      {owner && favorites && page?.folders && (
        <section className="shelfFolders" aria-label="收藏分组">
          <div className="shelfLine">
            <strong>收藏分组</strong>
            <Button
              type="text"
              rootClassName="uiAction"
              className="shelfAction"
              onClick={() => setOrganize('manage')}
            >
              <FolderOutlined />
              管理分组
            </Button>
          </div>
          <div className="shelfFilters">
            {[
              { id: 'all', name: '全部', count: page.folders.total },
              { id: 'ungrouped', name: '未分组', count: page.folders.ungrouped },
              ...page.folders.items,
            ].map((g) => (
              <Button
                type="text"
                rootClassName="uiAction"
                key={g.id}
                aria-pressed={folder === g.id}
                onClick={() => chooseFolder(g.id)}
              >
                <span>{g.name}</span>
                <small>{g.count}</small>
              </Button>
            ))}
          </div>
        </section>
      )}
      {organize && (
        <FolderDialog
          article={organize === 'manage' ? undefined : organize}
          onUnfavorite={
            organize === 'manage'
              ? undefined
              : () => {
                  confirm({ kind: 'unfavorite', item: organize })
                }
          }
          close={(changed, deleted) => {
            setOrganize(undefined)
            if (deleted.includes(folder)) chooseFolder('all')
            else if (changed) refresh()
          }}
        />
      )}
      {history && settings && (
        <section className="shelfPrefs">
          <div className="shelfLine">
            <span>
              {temporary
                ? '仅在本页记录，刷新后清空'
                : settings.mode === 'paused'
                  ? '已暂停记录，旧进度仍可手动打开'
                  : '已开启跨设备阅读记录'}
            </span>
            {settings.mode !== 'enabled' && (
              <Button
                type="text"
                rootClassName="uiAction"
                className="shelfAction"
                disabled={busy}
                onClick={() => apply()}
              >
                {temporary ? '开启跨设备阅读记录' : '恢复记录'}
              </Button>
            )}
          </div>
          {managing && (
            <>
              <p>仅控制个人书架中的阅读历史。站点仍会统计访问并保留管理操作日志。</p>
              <div className="shelfLine">
                {settings.mode !== 'paused' && (
                  <Button
                    type="text"
                    rootClassName="uiAction"
                    className="shelfAction"
                    disabled={busy}
                    onClick={() => {
                      setAlsoClear(false)
                      confirm({ kind: 'pause' })
                    }}
                  >
                    暂停记录
                  </Button>
                )}
                <Button
                  type="text"
                  rootClassName="uiAction"
                  className="shelfAction"
                  disabled={busy || (temporary && !items.length)}
                  onClick={() => confirm({ kind: 'clear' })}
                >
                  清空全部历史
                </Button>
              </div>
            </>
          )}
        </section>
      )}
      {action && (
        <SiteDialog
          label="确认操作"
          className="shelfConfirm"
          alert
          busy={busy}
          onCancel={() => confirm(undefined)}
        >
          <strong>
            {action.kind === 'unfavorite'
              ? '取消收藏《' + action.item.title + '》？'
              : action.kind === 'pause'
                ? '暂停阅读记录？'
                : action.kind === 'delete'
                  ? '删除《' + action.item.title + '》的全部阅读记录？'
                  : '清空全部阅读历史？'}
          </strong>
          {action.kind === 'pause' && (
            <Checkbox
              disabled={busy}
              checked={alsoClear}
              onChange={(e) => setAlsoClear(e.target.checked)}
            >
              {' '}
              同时清空历史
            </Checkbox>
          )}
          {action.kind === 'unfavorite' ? (
            <p>将从所有分组中移除。阅读历史和稍后再读会保留。</p>
          ) : (
            (action.kind !== 'pause' || alsoClear) && (
              <p>
                {temporary ? '将清除本页的临时记录。' : '将删除所有设备上对应的进度和日历记录。'}
                保留收藏、稍后再读、书签、高亮和笔记。此操作无法撤销。
              </p>
            )
          )}
          <div className="shelfLine">
            <Button
              type="text"
              rootClassName="uiAction"
              className="shelfAction"
              autoFocus
              disabled={busy}
              onClick={() => confirm(undefined)}
            >
              取消
            </Button>
            <Button
              type="text"
              rootClassName="uiAction"
              className="shelfAction"
              disabled={busy}
              onClick={() => apply(action)}
            >
              确认
              {action.kind === 'unfavorite'
                ? '取消收藏'
                : action.kind === 'pause'
                  ? '暂停'
                  : action.kind === 'delete'
                    ? '删除'
                    : '清空'}
            </Button>
          </div>
        </SiteDialog>
      )}
      {error && (
        <p role="alert">
          {error}{' '}
          <Button type="text" rootClassName="uiAction" className="shelfAction" onClick={refresh}>
            刷新
          </Button>
        </p>
      )}
      {busy && <p role="status">正在更新书架…</p>}
      {history && owner && unsynced.length > 0 && (
        <div className="shelfLine" role="status">
          <span>有 {unsynced.length} 篇阅读进度尚未同步</span>
          <Button
            type="text"
            rootClassName="uiAction"
            className="shelfAction"
            disabled={busy}
            onClick={refresh}
          >
            重试同步
          </Button>
          <Button
            type="text"
            rootClassName="uiAction"
            className="shelfAction"
            disabled={busy}
            onClick={() => onNavigate({ name: 'article', params: { id: unsynced[0] } })}
          >
            打开核对
          </Button>
        </div>
      )}
      {history && last && (
        <Button
          type="text"
          rootClassName="uiAction"
          className="shelfContinue"
          onClick={() => open(last)}
        >
          <span>继续阅读 · {last.progress ?? 0}%</span>
          <strong>{last.title}</strong>
          <ArrowRightOutlined />
        </Button>
      )}
      {(!owner || (page && !items.length)) && !error && !busy && (
        <section className={calendar ? 'shelfEmpty dayEmpty' : 'shelfEmpty'}>
          {!calendar && (
            <div className="shelfFan" aria-hidden="true">
              {[0, 1, 5].map((n) => (
                <img key={n} src={'/notes/' + n + '.webp'} alt="" />
              ))}
            </div>
          )}
          <h2>{owner ? empty : '登录后查看' + tabs[tab][0]}</h2>
          <p>
            {tab === 'marks'
              ? '登录后可在多台设备上查看自己的书签、高亮和笔记。'
              : calendar
                ? '开启跨设备阅读记录后，在正文停留 5 秒即可记录。'
                : favorites && folder !== 'all'
                  ? '在「全部」中点击整理收藏，可以调整文章所属分组。'
                  : tab === 'later'
                    ? '在文章中点击「稍后再读」，把它留到有空时。'
                    : history
                      ? '在这里找回上次读到的段落。'
                      : '点击文章的收藏按钮，将喜欢的内容留在这里。'}
          </p>
          <Button
            type="text"
            rootClassName="uiAction"
            className="journalAction"
            onClick={() => onNavigate({ name: owner ? (island ? 'library' : 'home') : 'auth' })}
          >
            {owner ? '去看文章' : '去登录'} <ArrowRightOutlined />
          </Button>
        </section>
      )}
      <section className="shelfBooks">
        {items.map((entry) => (
          <article key={entry.id}>
            <Button
              type="text"
              rootClassName="uiAction"
              className="shelfOpen"
              onClick={() => open(entry)}
            >
              <span>
                <img
                  {...previewSources(entry.cover || noteCover(entry.id))}
                  alt=""
                  loading="lazy"
                  onError={(e) =>
                    recoverImage(e.currentTarget, entry.cover || noteCover(entry.id), entry.id)
                  }
                />
                {entry.isFavorited && <i aria-label="已收藏" />}
              </span>
              <strong>{entry.title}</strong>
              <small>
                {entry.category}
                {entry.progress != null && (
                  <span>{entry.progress === 100 ? '已读完' : '已读 ' + entry.progress + '%'}</span>
                )}
              </small>
              {entry.progress != null && (
                <Progress
                  showInfo={false}
                  size="small"
                  strokeColor="var(--accent)"
                  percent={entry.progress}
                  aria-label="阅读进度"
                />
              )}
            </Button>
            {favorites && (
              <div className="folderTags">
                {page?.folders?.items
                  .filter((g) => entry.folderIds?.includes(g.id))
                  .map((g) => (
                    <span key={g.id}>{g.name}</span>
                  ))}
                {!entry.folderIds?.length && <span>未分组</span>}
              </div>
            )}
            <div className="shelfLine">
              {entry.savedAt && (
                <time dateTime={entry.savedAt}>
                  {calendar
                    ? new Date(entry.savedAt).toLocaleTimeString('zh-CN', {
                        hour: '2-digit',
                        minute: '2-digit',
                        timeZone: 'Asia/Shanghai',
                      })
                    : new Date(entry.savedAt).toLocaleDateString('zh-CN', {
                        timeZone: 'Asia/Shanghai',
                      })}
                </time>
              )}
              {favorites ? (
                <>
                  <Button
                    type="text"
                    rootClassName="uiAction"
                    className="shelfAction"
                    disabled={busy}
                    onClick={() => setOrganize(entry)}
                  >
                    整理收藏
                  </Button>
                  <Button
                    type="text"
                    rootClassName="uiAction"
                    className="shelfAction shelfUnfavorite"
                    disabled={busy}
                    onClick={() => confirm({ kind: 'unfavorite', item: entry })}
                  >
                    取消收藏
                  </Button>
                </>
              ) : (
                !calendar && (
                  <Button
                    type="text"
                    rootClassName="uiAction"
                    disabled={busy}
                    className="shelfAction"
                    onClick={() =>
                      history
                        ? confirm({ kind: 'delete', item: entry })
                        : execute(async () => {
                            await readingAPI.later(entry.id, false)
                          })
                    }
                  >
                    {history ? '删除记录' : '移出待读'}
                  </Button>
                )
              )}
            </div>
          </article>
        ))}
      </section>
      {page?.nextCursor && (
        <Button
          type="text"
          rootClassName="uiAction"
          className="shelfAction"
          disabled={busy}
          onClick={more}
        >
          加载更多
        </Button>
      )}
    </main>
  )
}
