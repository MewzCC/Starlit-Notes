import { Avatar, Switch } from 'antd'
import { useEffect, useState } from 'react'
import { getArticles } from '../../api/article'
import type { ReadingEntry } from '../../stores/readingStore'
import {
  ArrowRightOutlined,
  HistoryOutlined,
  SafetyCertificateOutlined,
  SettingOutlined,
  StarOutlined,
  UserOutlined,
} from '@ant-design/icons'
import type { Route } from '../../types/route'
import { useUserStore } from '../../stores/userStore'
import { useReadingStore } from '../../stores/readingStore'
import { useSettingsStore } from '../../stores/settingsStore'
import UserProfileEdit from './UserProfileEdit'
import { noteCover } from '../../utils/noteCover'
import { previewSources, recoverImage } from '../../utils/media'
import StationArt from '../Drive/StationArt'
import './user-page.css'

const sections = {
  profile: { label: '个人资料', icon: UserOutlined },
  favorites: { label: '我的收藏', icon: StarOutlined },
  history: { label: '浏览历史', icon: HistoryOutlined },
  settings: { label: '账号设置', icon: SettingOutlined },
}
type Tab = keyof typeof sections
interface UserPageProps {
  onNavigate: (route: Route) => void
  tab?: Tab
}

export default function UserPage({ onNavigate, tab = 'profile' }: UserPageProps) {
  const {
    presentation,
    islandDayCycle,
    setIslandDayCycle,
    enableSakura,
    toggleSakura,
    theme,
    setTheme,
  } = useSettingsStore()
  const user = useUserStore((s) => s.userInfo)
  const demoShelf =
    import.meta.env.DEV && import.meta.env.MODE === 'demo' && presentation === 'classic'
  const readerId = user?.id ?? (demoShelf ? 'passenger' : undefined)
  const { owner, entries } = useReadingStore()
  const [favorites, setFavorites] = useState<{
    owner?: string
    list: ReadingEntry[]
    error?: boolean
  }>({ list: [] })
  const [retry, setRetry] = useState(0)
  useEffect(() => {
    if (tab !== 'favorites' || !readerId) return
    let active = true
    setFavorites({ list: [] })
    void (async () => {
      try {
        const list: ReadingEntry[] = []
        for (let page = 1; ; page++) {
          const { data } = await getArticles({ favorited: true, page, pageSize: 100 }, true)
          if (!active) return
          if (data.code !== 200) throw new Error(data.message)
          list.push(...data.data.list.map((a) => ({ ...a, isFavorited: true })))
          if (!data.data.list.length || list.length >= data.data.total) break
        }
        if (active) setFavorites({ owner: readerId, list })
      } catch {
        if (active) setFavorites({ owner: readerId, list: [], error: true })
      }
    })()
    return () => {
      active = false
    }
  }, [readerId, tab, retry])
  const reading =
    tab === 'favorites'
      ? favorites.owner === readerId
        ? favorites.list
        : []
      : owner === readerId
        ? entries
        : []
  if (presentation === 'classic' && (tab === 'favorites' || tab === 'history')) {
    const saved = tab === 'favorites'
    return (
      <main className="journalMain readingShelf">
        <h1>阅读书架</h1>
        <nav aria-label="阅读书架">
          {(['favorites', 'history'] as const).map((key) => (
            <button
              key={key}
              aria-current={tab === key ? 'page' : undefined}
              onClick={() => onNavigate({ name: 'user', params: { tab: key } })}
            >
              {key === 'favorites' ? (
                <StarOutlined aria-hidden="true" />
              ) : (
                <HistoryOutlined aria-hidden="true" />
              )}
              {sections[key].label}
            </button>
          ))}
        </nav>
        {tab === 'favorites' && readerId && favorites.owner !== readerId ? (
          <p role="status">正在加载收藏…</p>
        ) : tab === 'favorites' && favorites.error ? (
          <p role="alert">
            收藏加载失败。<button onClick={() => setRetry((n) => n + 1)}>重试</button>
          </p>
        ) : !readerId || !reading.length ? (
          <section className="shelfEmpty" key={tab}>
            <div className="shelfFan" aria-hidden="true">
              {[0, 1, 5].map((n) => (
                <img key={n} src={'/notes/' + n + '.webp'} alt="" />
              ))}
            </div>
            <h2>
              {!readerId
                ? '登录后查看' + sections[tab].label
                : saved
                  ? '还没有收藏的文章'
                  : '还没有阅读记录'}
            </h2>
            <p>
              {saved
                ? '在文章底部点击书签图标，把想再读的文章留在这里。'
                : '打开一篇文章，就能在这里找到上次读到的位置。'}
            </p>
            <button
              className="journalAction"
              onClick={() => onNavigate({ name: readerId ? 'home' : 'auth' })}
            >
              {readerId ? '去看文章' : '去登录'}
              <ArrowRightOutlined />
            </button>
          </section>
        ) : (
          <>
            <p className="journalSub">
              {saved
                ? `已收藏 ${reading.length} 篇文章，收藏状态已保存。`
                : `本次浏览读过 ${reading.length} 篇文章，刷新后浏览记录会清空。`}
            </p>
            <section className="shelfBooks" key={tab}>
              {reading.map((entry) => (
                <button
                  key={entry.id}
                  onClick={() => onNavigate({ name: 'article', params: { id: entry.id } })}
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
                    <span>
                      {entry.progress === 100 ? '已读完' : '已读 ' + (entry.progress ?? 0) + '%'}
                    </span>
                  </small>
                  <progress value={entry.progress ?? 0} max="100" aria-label="阅读进度" />
                </button>
              ))}
            </section>
          </>
        )}
      </main>
    )
  }
  if (!user)
    return (
      <main className="journalMain journalStatus">
        <h2>登录后查看你的个人资料</h2>
        <button className="journalAction" onClick={() => onNavigate({ name: 'auth' })}>
          去登录
          <ArrowRightOutlined />
        </button>
      </main>
    )
  return (
    <main className="journalMain userRoot">
      <aside className="userSide">
        <div className="userBadge">
          <Avatar size={64} src={user.avatar || undefined} icon={<UserOutlined />} />
          <div>
            <strong>{user.name}</strong>
            {user.roles?.includes('admin') && <span>管理员</span>}
            {user.bio && <p className="journalSub">{user.bio}</p>}
          </div>
        </div>
        <nav className="userMenu" aria-label="个人中心">
          {(Object.keys(sections) as Tab[]).map((key) => {
            const { label, icon: Icon } = sections[key]
            return (
              <button
                key={key}
                aria-current={tab === key ? 'page' : undefined}
                onClick={() => {
                  if (tab !== key) onNavigate({ name: 'user', params: { tab: key } })
                }}
              >
                <Icon />
                {label}
              </button>
            )
          })}
          {user.roles?.includes('admin') && (
            <button onClick={() => onNavigate({ name: 'admin' })}>
              <SafetyCertificateOutlined />
              系统管理
            </button>
          )}
        </nav>
      </aside>
      <section className="userMain">
        <div className="islandKicker">MY ISLAND · 个人中心</div>
        <h1>{sections[tab].label}</h1>
        {tab === 'profile' && (
          <>
            <p className="journalSub">
              {import.meta.env.DEV && import.meta.env.MODE === 'demo'
                ? '演示资料仅在本页生效，请勿填写真实个人信息。'
                : '修改后会自动保存。'}
            </p>
            <UserProfileEdit />
          </>
        )}
        {(tab === 'favorites' || tab === 'history') && (
          <>
            <p className="journalSub">
              仅显示本次浏览期间{tab === 'history' ? '读过' : '收藏'}的文章，刷新页面后重置。
            </p>
            {reading.length ? (
              reading.map(({ id, title, category }) => (
                <button
                  className="userStory"
                  key={id}
                  onClick={() => onNavigate({ name: 'article', params: { id } })}
                >
                  <span>
                    <small>{category}</small>
                    {title}
                  </span>
                  <ArrowRightOutlined />
                </button>
              ))
            ) : (
              <div className="userEmpty">
                {presentation === 'island' && <StationArt id="notes" />}
                <p>还没有{tab === 'history' ? '阅读记录' : '收藏的文章'}。</p>
                <button
                  className="journalAction"
                  onClick={() =>
                    onNavigate({ name: presentation === 'island' ? 'library' : 'archive' })
                  }
                >
                  {presentation === 'island' ? '去书店逛逛' : '浏览文章归档'} <ArrowRightOutlined />
                </button>
              </div>
            )}
          </>
        )}
        {tab === 'settings' && (
          <>
            <h2>阅读主题</h2>
            <div className="journalTools">
              {(['light', 'dark', 'system'] as const).map((key, i) => (
                <button
                  key={key}
                  aria-pressed={theme === key}
                  className="journalChip"
                  onClick={() => {
                    if (presentation === 'island') setIslandDayCycle(false)
                    setTheme(key)
                  }}
                >
                  {['浅色', '深色', '跟随系统'][i]}
                </button>
              ))}
            </div>
            <div className="userOption">
              <div>
                小岛自动昼夜
                <p className="journalSub">开启后，每 8 分钟循环一次。关闭后使用阅读主题。</p>
              </div>
              <Switch
                checked={islandDayCycle}
                aria-label="小岛自动昼夜"
                onChange={setIslandDayCycle}
              />
            </div>
            <div className="userOption">
              <div>
                樱花特效<p className="journalSub">控制经典博客的飘落花瓣。</p>
              </div>
              <Switch checked={enableSakura} onChange={toggleSakura} aria-label="樱花特效" />
            </div>
          </>
        )}
      </section>
    </main>
  )
}
