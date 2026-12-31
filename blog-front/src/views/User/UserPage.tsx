import { Avatar, Button, Switch } from 'antd'
import ReadingShelf from './ReadingShelf'
import { useReadingStore } from '../../stores/readingStore'
import { demoReading } from '../../api/reading'
import {
  BookOutlined,
  CalendarOutlined,
  ClockCircleOutlined,
  ArrowRightOutlined,
  HistoryOutlined,
  SafetyCertificateOutlined,
  SettingOutlined,
  StarOutlined,
  UserOutlined,
} from '@ant-design/icons'
import { isReadingTab, type Route, type UserTab } from '../../types/route'
import { useUserStore } from '../../stores/userStore'
import { useSettingsStore } from '../../stores/settingsStore'
import UserProfileEdit from './UserProfileEdit'
import './user-page.css'

const sections = {
  profile: { label: '个人资料', icon: UserOutlined },
  favorites: { label: '我的收藏', icon: StarOutlined },
  later: { label: '稍后再读', icon: ClockCircleOutlined },
  marks: { label: '书签与笔记', icon: BookOutlined },
  calendar: { label: '阅读日历', icon: CalendarOutlined },
  history: { label: '阅读历史', icon: HistoryOutlined },
  settings: { label: '账号设置', icon: SettingOutlined },
} satisfies Record<UserTab, unknown>
type Tab = UserTab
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
  const sessionId = useReadingStore((s) => s.sessionId)
  if (isReadingTab(tab)) {
    const owner = user?.id ?? (demoReading ? 'passenger' : null)
    return (
      <ReadingShelf
        key={tab + '-' + sessionId}
        owner={owner}
        tab={tab}
        island={presentation === 'island'}
        onNavigate={onNavigate}
      />
    )
  }
  if (!user)
    return (
      <main className="journalMain journalStatus">
        <h2>登录后查看你的个人资料</h2>
        <Button
          type="text"
          rootClassName="uiAction"
          className="journalAction"
          onClick={() => onNavigate({ name: 'auth' })}
        >
          去登录
          <ArrowRightOutlined />
        </Button>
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
              <Button
                type="text"
                rootClassName="uiAction"
                key={key}
                aria-current={tab === key ? 'page' : undefined}
                onClick={() => {
                  if (tab !== key) onNavigate({ name: 'user', params: { tab: key } })
                }}
              >
                <Icon />
                {label}
              </Button>
            )
          })}
          {user.roles?.includes('admin') && (
            <Button
              type="text"
              rootClassName="uiAction"
              onClick={() => onNavigate({ name: 'admin' })}
            >
              <SafetyCertificateOutlined />
              系统管理
            </Button>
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
        {tab === 'settings' && (
          <>
            <h2>阅读主题</h2>
            <div className="journalTools">
              {(['light', 'dark', 'system'] as const).map((key, i) => (
                <Button
                  type="text"
                  rootClassName="uiAction"
                  key={key}
                  aria-pressed={theme === key}
                  className="journalChip"
                  onClick={() => {
                    if (presentation === 'island') setIslandDayCycle(false)
                    setTheme(key)
                  }}
                >
                  {['浅色', '深色', '跟随系统'][i]}
                </Button>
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
