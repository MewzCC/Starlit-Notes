import { Button, Dropdown, Form, Input, Tooltip, type InputRef, type MenuProps } from 'antd'
import NotificationCenter from './NotificationCenter'
import type { InboxState } from './useInbox'
import NoteTheme from './NoteTheme'
import { useEffect, useRef, useState } from 'react'
import type { Route } from '../../types/route'
import './navbar.css'
import ModeSwitch from './ModeSwitch'
import { chapterOrder, chapters, navTitles } from '../../views/Drive/chapters'
import { useUserStore } from '../../stores/userStore'
import { useSettingsStore } from '../../stores/settingsStore'
import {
  BellOutlined,
  HomeOutlined,
  HistoryOutlined,
  StarOutlined,
  MessageOutlined,
  UserOutlined,
  EllipsisOutlined,
  EditOutlined,
  BgColorsOutlined,
  CheckOutlined,
  SearchOutlined,
} from '@ant-design/icons'

export type NavBarProps = {
  inbox: InboxState
  favorites?: boolean
  current: Route['name']
  onNavigate: (route: Route) => void
  onOpenAuth: () => void
  onOpenRegister: () => void
  onLogout: () => void
  onSwitch: () => void
}

export default function NavBar({
  inbox,
  current,
  favorites,
  onNavigate,
  onOpenAuth,
  onOpenRegister,
  onLogout,
  onSwitch,
}: NavBarProps) {
  const [query, setQuery] = useState('')
  const [mobileOpen, setMobileOpen] = useState(false)
  const userInfo = useUserStore((s) => s.userInfo)
  const isAdmin = userInfo?.roles?.includes('admin')
  const canWrite = isAdmin || (import.meta.env.DEV && import.meta.env.MODE === 'demo')
  const { theme, setTheme, enableGuestbook, presentation } = useSettingsStore()
  const classic = presentation === 'classic'
  const [showInbox, setShowInbox] = useState(false)
  const nav = useRef<HTMLElement>(null)
  const burger = useRef<HTMLButtonElement>(null)
  const links = chapterOrder
    .filter((id) => id !== 'search' && (!classic || (id !== 'notes' && id !== 'work')))
    .map((id) => ({
      label: navTitles[id],
      route:
        id === 'home' && (classic || current !== 'home')
          ? ({ name: 'home' } as const)
          : chapters[id],
    }))
  const menu = (mobile: boolean) =>
    links
      .filter(({ route }) => enableGuestbook || route.name !== 'guestbook')
      .map(({ route, label }) => (
        <Button
          type="text"
          rootClassName="uiAction"
          key={route.name}
          className={mobile ? 'navMobileMenuItem' : 'navMenuItem'}
          aria-current={current === route.name || route.name === 'plaza' ? 'page' : undefined}
          onClick={() => handleNav(route)}
        >
          {label}
        </Button>
      ))
  useEffect(() => {
    if (!mobileOpen) return
    const dismiss = (event: Event) => {
      if (!nav.current?.contains(event.target as Node)) setMobileOpen(false)
    }
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMobileOpen(false)
        burger.current?.focus()
      }
    }
    document.addEventListener('pointerdown', dismiss)
    document.addEventListener('focusin', dismiss)
    document.addEventListener('keydown', escape)
    return () => {
      document.removeEventListener('pointerdown', dismiss)
      document.removeEventListener('focusin', dismiss)
      document.removeEventListener('keydown', escape)
    }
  }, [mobileOpen])

  const onSearchSubmit = () => {
    if (query.trim() || !classic) {
      onNavigate({ name: 'search', params: { query: query.trim() } })
      setMobileOpen(false)
    }
  }

  const searchInput = useRef<InputRef>(null)
  useEffect(() => {
    if (!classic) return
    const focusSearch = (e: KeyboardEvent) => {
      if (
        e.key !== '/' ||
        e.ctrlKey ||
        e.altKey ||
        e.metaKey ||
        document.querySelector('.ant-modal-wrap') ||
        (e.target instanceof HTMLElement &&
          (e.target.isContentEditable || e.target.matches('input, textarea, select')))
      )
        return
      e.preventDefault()
      searchInput.current?.focus()
    }
    document.addEventListener('keydown', focusSearch)
    return () => document.removeEventListener('keydown', focusSearch)
  }, [classic])
  const searchForm = (
    <Form className={classic ? 'noteSearch' : 'navSearch'} onFinish={onSearchSubmit} role="search">
      <Button
        type="text"
        htmlType="submit"
        className={classic ? '' : 'navSearchSubmit'}
        aria-label={classic ? '提交搜索' : '打开瞭望台搜索'}
      >
        <SearchOutlined aria-hidden="true" />
      </Button>
      <Input
        variant="borderless"
        className={classic ? '' : 'navSearchInput'}
        ref={classic ? searchInput : undefined}
        placeholder="搜索文章"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        aria-label="搜索文章"
        enterKeyHint="search"
        required={classic}
      />
      {classic && !query && <kbd aria-hidden="true">/</kbd>}
    </Form>
  )

  const handleNav = (route: Route) => {
    onNavigate(route)
    setMobileOpen(false)
  }

  const themeItems: MenuProps['items'] = [
    {
      key: 'light',
      label: '浅色模式',
      icon: theme === 'light' ? <CheckOutlined /> : undefined,
      onClick: () => setTheme('light'),
    },
    {
      key: 'dark',
      label: '深色模式',
      icon: theme === 'dark' ? <CheckOutlined /> : undefined,
      onClick: () => setTheme('dark'),
    },
    {
      key: 'system',
      label: '跟随系统',
      icon: theme === 'system' ? <CheckOutlined /> : undefined,
      onClick: () => setTheme('system'),
    },
  ]

  const userItems: MenuProps['items'] = [
    {
      key: 'notifications',
      label: '消息中心',
      onClick: () => handleNav({ name: 'notifications' }),
    },
    {
      key: 'profile',
      label: '个人主页',
      onClick: () => handleNav({ name: 'user' }),
    },
    {
      key: 'reading',
      label: '阅读书架',
      onClick: () => handleNav({ name: 'user', params: { tab: 'history' } }),
    },
    {
      key: 'account',
      label: '账号设置',
      onClick: () => handleNav({ name: 'user', params: { tab: 'settings' } }),
    },
    ...(canWrite
      ? [
          {
            key: 'admin',
            label: '后台管理',
            onClick: () => handleNav({ name: 'admin' }),
          },
        ]
      : []),
    {
      type: 'divider',
    },
    {
      key: 'logout',
      label: '退出登录',
      danger: true,
      onClick: onLogout,
    },
  ]

  if (classic) {
    const more: MenuProps['items'] = [
      { key: 'category', label: '全部分类', onClick: () => handleNav(chapters.category) },
      ...(canWrite
        ? [
            {
              key: 'manageCategories',
              label: '分类管理',
              onClick: () => handleNav({ name: 'admin', params: { tab: 'categories' } }),
            },
            {
              key: 'manageTags',
              label: '标签管理',
              onClick: () => handleNav({ name: 'admin', params: { tab: 'tags' } }),
            },
            {
              key: 'manageAI',
              label: 'AI 配置',
              onClick: () => handleNav({ name: 'admin', params: { tab: 'ai' } }),
            },
          ]
        : []),
      { key: 'tag', label: '标签', onClick: () => handleNav(chapters.tag) },
      { key: 'theme', label: '阅读主题', children: themeItems },
      ...(!userInfo ? [{ key: 'register', label: '注册', onClick: onOpenRegister }] : []),
    ]
    return (
      <>
        <header className="noteTop">
          <Button
            type="text"
            className="noteBrand"
            aria-label="星夜随笔 Starlit Notes 首页"
            onClick={() => handleNav({ name: 'home' })}
          >
            <img src="/starlit-96.png" width="42" height="42" alt="" />
            <span>
              星夜随笔<small>Starlit Notes</small>
            </span>
          </Button>
          {searchForm}
          <div>
            {canWrite && (
              <Button
                type="text"
                className="noteWrite"
                aria-label="写文章"
                onClick={() => handleNav({ name: 'editor' })}
              >
                <EditOutlined />
                <span>写文章</span>
              </Button>
            )}
            {userInfo && (
              <Button
                type="text"
                className="inboxBell"
                aria-label={`消息通知，${inbox.count} 条未读`}
                aria-haspopup={current === 'notifications' ? undefined : 'dialog'}
                aria-expanded={current === 'notifications' ? undefined : showInbox}
                onClick={() => {
                  if (current !== 'notifications') return setShowInbox(true)
                  inbox.reload()
                  window.scrollTo({ top: 0 })
                }}
              >
                <BellOutlined />
                {inbox.count > 0 && <b>{inbox.count > 99 ? '99+' : inbox.count}</b>}
              </Button>
            )}
            <NoteTheme />
            {userInfo ? (
              <Dropdown menu={{ items: userItems }} trigger={['click']}>
                <Button type="text" className="noteAvatar" aria-label="账户菜单">
                  <img src={userInfo.avatar || '/starlit-96.png'} alt="" />
                </Button>
              </Dropdown>
            ) : (
              <Button
                type="primary"
                autoInsertSpace={false}
                className="noteLogin"
                onClick={onOpenAuth}
              >
                登录
              </Button>
            )}
          </div>
        </header>
        {userInfo && showInbox && (
          <NotificationCenter
            key={userInfo.id}
            inbox={inbox}
            onClose={() => setShowInbox(false)}
            onNavigate={(next) => {
              setShowInbox(false)
              handleNav(next)
            }}
          />
        )}
        <nav className="noteRail" aria-label="主导航">
          <Button
            type="text"
            aria-current={current === 'home' ? 'page' : undefined}
            onClick={() => handleNav({ name: 'home' })}
          >
            <HomeOutlined aria-hidden="true" />
            首页
          </Button>
          <Button
            type="text"
            aria-current={current === 'archive' ? 'page' : undefined}
            onClick={() => handleNav(chapters.archive)}
          >
            <HistoryOutlined aria-hidden="true" />
            归档
          </Button>
          <Button
            type="text"
            aria-current={favorites ? 'page' : undefined}
            onClick={() => handleNav({ name: 'user', params: { tab: 'favorites' } })}
          >
            <StarOutlined aria-hidden="true" />
            收藏
          </Button>
          {enableGuestbook && (
            <Button
              type="text"
              aria-current={current === 'guestbook' ? 'page' : undefined}
              onClick={() => handleNav(chapters.guestbook)}
            >
              <MessageOutlined aria-hidden="true" />
              留言
            </Button>
          )}
          <Button
            type="text"
            aria-current={current === 'about' ? 'page' : undefined}
            onClick={() => handleNav(chapters.about)}
          >
            <UserOutlined aria-hidden="true" />
            关于
          </Button>
          <ModeSwitch onSwitch={onSwitch} />
          <Dropdown menu={{ items: more }} trigger={['click']}>
            <Button type="text">
              <EllipsisOutlined aria-hidden="true" />
              更多
            </Button>
          </Dropdown>
        </nav>
      </>
    )
  }
  return (
    <header ref={nav} className="navRoot" role="navigation" aria-label="主导航">
      <Button
        type="text"
        rootClassName="uiAction"
        className="navBrand"
        aria-label="Starlit Notes 首页"
        onClick={() => handleNav({ name: !classic && current === 'home' ? 'plaza' : 'home' })}
      >
        <img className="navLogo" src="/starlit-96.png" alt="" width="40" height="40" />
        <span className="navName">Starlit Notes</span>
      </Button>
      <nav className="navMenu" aria-label="主菜单">
        {menu(false)}
      </nav>

      <div className="navActions">
        {searchForm}
        {canWrite && (
          <Tooltip title="写文章">
            <Button
              type="text"
              icon={<EditOutlined />}
              aria-label="写文章"
              onClick={() => handleNav({ name: 'editor' })}
              className="navWriteBtn"
            />
          </Tooltip>
        )}
        {(classic || current !== 'home') && (
          <Dropdown menu={{ items: themeItems }} placement="bottomRight" trigger={['click']} arrow>
            <Button
              type="text"
              icon={<BgColorsOutlined />}
              className="navWriteBtn"
              aria-label="切换明暗模式"
            />
          </Dropdown>
        )}
        <ModeSwitch
          onSwitch={() => {
            setMobileOpen(false)
            onSwitch()
          }}
        />
        {userInfo ? (
          <Dropdown menu={{ items: userItems }} trigger={['click']} placement="bottomRight" arrow>
            <Button type="text" rootClassName="uiAction" className="navUser" aria-label="账户菜单">
              <img src={userInfo.avatar} alt={userInfo.name} className="navUserAvatar" />
              <span className="navUserName">{userInfo.name}</span>
            </Button>
          </Dropdown>
        ) : (
          <div className="navAuthActions">
            <Button
              type="text"
              rootClassName="uiAction"
              className="navAuthBtn navAuthBtnLogin"
              onClick={onOpenAuth}
            >
              登录
            </Button>
            <Button
              type="text"
              rootClassName="uiAction"
              className="navAuthBtn navAuthBtnRegister"
              onClick={onOpenRegister}
            >
              注册
            </Button>
          </div>
        )}
        <Button
          type="text"
          rootClassName="uiAction"
          ref={burger}
          className="navBurger"
          aria-controls={mobileOpen ? 'nav-mobile-menu' : undefined}
          aria-label={mobileOpen ? '关闭菜单' : '打开菜单'}
          aria-expanded={mobileOpen ? 'true' : 'false'}
          onClick={() => setMobileOpen((v) => !v)}
        >
          <span className="navBurgerBar" />
        </Button>
      </div>

      {mobileOpen ? (
        <nav id="nav-mobile-menu" className="navMobileMenu" aria-label="移动端菜单">
          {searchForm}
          {menu(true)}
          {userInfo && (
            <Button
              type="text"
              rootClassName="uiAction"
              className="navMobileMenuItem"
              onClick={() => handleNav({ name: 'notifications' })}
            >
              <BellOutlined /> 消息中心
            </Button>
          )}
          {!userInfo && (
            <Button
              type="text"
              rootClassName="uiAction"
              className="navMobileMenuItem navMobileRegister"
              onClick={() => {
                setMobileOpen(false)
                onOpenRegister()
              }}
            >
              注册
            </Button>
          )}
        </nav>
      ) : null}
    </header>
  )
}
