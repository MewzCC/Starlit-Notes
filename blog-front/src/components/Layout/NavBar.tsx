import { useEffect, useRef, useState, type FormEvent } from 'react'
import type { Route } from '../../types/route'
import './navbar.css'
import ModeSwitch from './ModeSwitch'
import { chapterOrder, chapters, navTitles } from '../../views/Drive/chapters'
import { useUserStore } from '../../stores/userStore'
import { useSettingsStore } from '../../stores/settingsStore'
import { EditOutlined, BgColorsOutlined, CheckOutlined, SearchOutlined } from '@ant-design/icons'
import { Button, Tooltip, Dropdown, type MenuProps } from 'antd'

export type NavBarProps = {
  current: Route['name']
  onNavigate: (route: Route) => void
  onOpenAuth: () => void
  onOpenRegister: () => void
  onLogout: () => void
  onSwitch: () => void
}

export default function NavBar({
  current,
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
  const { theme, setTheme, enableGuestbook, presentation } = useSettingsStore()
  const classic = presentation === 'classic'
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
        <button
          key={route.name}
          className={mobile ? 'navMobileMenuItem' : 'navMenuItem'}
          aria-current={current === route.name || route.name === 'plaza' ? 'page' : undefined}
          onClick={() => handleNav(route)}
        >
          {label}
        </button>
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

  const onSearchSubmit = (e: FormEvent) => {
    e.preventDefault()
    if (query.trim() || !classic) {
      onNavigate({ name: 'search', params: { query: query.trim() } })
      setMobileOpen(false)
    }
  }

  const searchForm = (
    <form className="navSearch" onSubmit={onSearchSubmit} role="search">
      <button
        type="submit"
        className="navSearchSubmit"
        aria-label={classic ? '提交搜索' : '打开瞭望台搜索'}
      >
        <SearchOutlined aria-hidden="true" />
      </button>
      <input
        className="navSearchInput"
        placeholder="搜索文章"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        aria-label="搜索文章"
        enterKeyHint="search"
        required={classic}
      />
    </form>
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
      key: 'profile',
      label: '个人主页',
      onClick: () => handleNav({ name: 'user' }),
    },
    {
      key: 'account',
      label: '账号设置',
      onClick: () => handleNav({ name: 'user', params: { tab: 'settings' } }),
    },
    ...(isAdmin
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

  return (
    <header ref={nav} className="navRoot" role="navigation" aria-label="主导航">
      <button
        type="button"
        className="navBrand"
        aria-label="Starlit Notes 首页"
        onClick={() => handleNav({ name: !classic && current === 'home' ? 'plaza' : 'home' })}
      >
        <img className="navLogo" src="/starlit-96.png" alt="" width="40" height="40" />
        <span className="navName">Starlit Notes</span>
      </button>
      <nav className="navMenu" aria-label="主菜单">
        {menu(false)}
      </nav>

      <div className="navActions">
        {searchForm}
        {isAdmin && (
          <Tooltip title="发布文章">
            <Button
              type="text"
              icon={<EditOutlined />}
              aria-label="发布文章"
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
            <button type="button" className="navUser" aria-label="账户菜单">
              <img src={userInfo.avatar} alt={userInfo.name} className="navUserAvatar" />
              <span className="navUserName">{userInfo.name}</span>
            </button>
          </Dropdown>
        ) : (
          <div className="navAuthActions">
            <button className="navAuthBtn navAuthBtnLogin" type="button" onClick={onOpenAuth}>
              登录
            </button>
            <button
              className="navAuthBtn navAuthBtnRegister"
              type="button"
              onClick={onOpenRegister}
            >
              注册
            </button>
          </div>
        )}
        <button
          ref={burger}
          className="navBurger"
          aria-controls={mobileOpen ? 'nav-mobile-menu' : undefined}
          type="button"
          aria-label={mobileOpen ? '关闭菜单' : '打开菜单'}
          aria-expanded={mobileOpen ? 'true' : 'false'}
          onClick={() => setMobileOpen((v) => !v)}
        >
          <span className="navBurgerBar" />
        </button>
      </div>

      {mobileOpen ? (
        <nav id="nav-mobile-menu" className="navMobileMenu" aria-label="移动端菜单">
          {searchForm}
          {menu(true)}
          {!userInfo && (
            <button
              className="navMobileMenuItem navMobileRegister"
              onClick={() => {
                setMobileOpen(false)
                onOpenRegister()
              }}
            >
              注册
            </button>
          )}
        </nav>
      ) : null}
    </header>
  )
}
