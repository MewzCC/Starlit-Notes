import 'dayjs/locale/zh-cn'
import zhCN from 'antd/locale/zh_CN'
import { Button, ConfigProvider, theme } from 'antd'
import {
  Suspense,
  lazy,
  startTransition,
  useEffect,
  useLayoutEffect,
  useMemo,
  useState,
} from 'react'
import type {
  AuthMode,
  ForgotErrors,
  LoginErrors,
  LoginFormValue,
  PasswordStrength,
  RegisterErrors,
  RegisterFormValue,
} from './components/AuthCard/AuthCard'
import { useInbox } from './components/Layout/useInbox'
import NotificationCenter from './components/Layout/NotificationCenter'
import NavBar from './components/Layout/NavBar'
import './styles/journal.css'
import './styles/classic.css'
import './styles/notes-pages.css'
import NoteDock from './components/Layout/NoteDock'
import IslandBook from './views/Drive/IslandBook'
import { chapterLoaders } from './views/Drive/chapterLoaders'
import SakuraEffect from './components/Effects/SakuraEffect'
import MessageProvider, { message } from './components/Message/MessageProvider'
import type { Route } from './types/route'
import { routeToUrl, urlToRoute } from './utils/routing'
import type { StationId } from './views/Drive/island'
import {
  getUserInfo,
  login,
  logout,
  register,
  resetPassword,
  sendRegisterCode,
  sendResetPasswordCode,
} from './api/auth'
import { getSiteSettings } from './api/site'
import { useUserStore } from './stores/userStore'
import { useReadingStore } from './stores/readingStore'
import { syncSavedSettings, useSettingsStore } from './stores/settingsStore'
import ClassicHome from './views/Home/ClassicHome'

const Assistant = lazy(() => import('./components/Assistant/Assistant'))
const HomePage = lazy(() => import('./views/Home/HomePage'))
const PlazaPage = lazy(chapterLoaders.plaza)
const ShelfPage = lazy(chapterLoaders.shelf)
const LoginPage = lazy(() => import('./views/LoginPage/LoginPage'))
const ArticlePage = lazy(() => import('./views/Article/ArticlePage'))
const CategoryPage = lazy(chapterLoaders.topics)
const UserPage = lazy(() => import('./views/User/UserPage'))
const SearchPage = lazy(chapterLoaders.search)
const ArchivePage = lazy(chapterLoaders.archive)
const GuestbookPage = lazy(chapterLoaders.guestbook)
const AboutPage = lazy(chapterLoaders.about)
const ArticleEditorPage = lazy(() => import('./views/Editor/ArticleEditorPage'))
const AdminPage = lazy(() => import('./views/Admin/AdminPage'))
const NotFoundPage = lazy(() => import('./views/NotFound/NotFoundPage'))

const isLikelyEmail = (value: string) => /^\S+@\S+\.\S+$/.test(value.trim())

const getPasswordStrength = (password: string): PasswordStrength => {
  const rules = [
    password.length >= 8,
    /[a-z]/.test(password),
    /[A-Z]/.test(password),
    /\d/.test(password),
    /[^\w\s]/.test(password),
  ]
  const score = rules.reduce((acc, ok) => acc + (ok ? 1 : 0), 0)
  const percent = Math.round((score / rules.length) * 100)
  const label =
    score <= 1 ? '弱' : score === 2 ? '一般' : score === 3 ? '良好' : score === 4 ? '强' : '很强'
  return { percent, label }
}

export default function App() {
  const [mode, setMode] = useState<AuthMode>('login')
  const [route, setRoute] = useState<Route>(urlToRoute)
  const { theme: appTheme, applyServerSettings, presentation, setPresentation } = useSettingsStore()
  const island = presentation === 'island' && route.name !== 'admin' && route.name !== 'editor'
  useEffect(syncSavedSettings, [])
  useEffect(() => {
    const refreshAI = () => {
      void getSiteSettings(true)
        .then(({ data }) => {
          if (data.code === 200) setAIEnabled(!!data.data.aiEnabled)
        })
        .catch(() => {})
    }
    window.addEventListener('focus', refreshAI)
    return () => window.removeEventListener('focus', refreshAI)
  }, [])
  const [assistantHost, setAssistantHost] = useState<HTMLDivElement | null>(null)
  const [aiEnabled, setAIEnabled] = useState(false)
  const assistantOwner = useUserStore((s) => s.userInfo?.id)
  const inbox = useInbox(assistantOwner)
  const reading = island && route.name !== 'home'
  const [islandDark, setIslandDark] = useState(appTheme === 'dark')
  const [visits, setVisits] = useState<StationId[]>([])
  const [mapRequest, setMapRequest] = useState(0)
  const [overviewRequest, setOverviewRequest] = useState(0)
  const [skipFlight, setSkipFlight] = useState(reading)
  const [turn, setTurn] = useState({ pages: [] as Route[], backward: false })
  const [isDark, setIsDark] = useState(true)

  const [loginValue, setLoginValue] = useState<LoginFormValue>({ account: '', password: '' })
  const [loginErrors, setLoginErrors] = useState<LoginErrors>({})
  const [loginSubmitting, setLoginSubmitting] = useState(false)

  const [registerValue, setRegisterValue] = useState<RegisterFormValue>({
    email: '',
    code: '',
    password: '',
    confirmPassword: '',
  })
  const [registerErrors, setRegisterErrors] = useState<RegisterErrors>({})
  const [registerSubmitting, setRegisterSubmitting] = useState(false)
  const [registerCodeSecondsLeft, setRegisterCodeSecondsLeft] = useState(0)
  const [registerCodeSending, setRegisterCodeSending] = useState(false)

  const [forgotValue, setForgotValue] = useState({
    email: '',
    code: '',
    password: '',
    confirmPassword: '',
  })
  const [forgotErrors, setForgotErrors] = useState<ForgotErrors>({})
  const [forgotSubmitting, setForgotSubmitting] = useState(false)
  const [forgotCodeSecondsLeft, setForgotCodeSecondsLeft] = useState(0)
  const [forgotCodeSending, setForgotCodeSending] = useState(false)

  const registerStrength = useMemo(
    () => getPasswordStrength(registerValue.password),
    [registerValue.password],
  )
  const forgotStrength = useMemo(
    () => getPasswordStrength(forgotValue.password),
    [forgotValue.password],
  )

  useLayoutEffect(() => {
    const checkSystem = () => window.matchMedia('(prefers-color-scheme: dark)').matches

    const updateTheme = () => {
      const dark = appTheme === 'system' ? checkSystem() : appTheme === 'dark'
      setIsDark(dark)
      document.documentElement.setAttribute('data-theme', dark ? 'dark' : 'light')
    }

    updateTheme()

    if (appTheme === 'system') {
      const media = window.matchMedia('(prefers-color-scheme: dark)')
      const listener = (event: MediaQueryListEvent) => {
        setIsDark(event.matches)
        document.documentElement.setAttribute('data-theme', event.matches ? 'dark' : 'light')
      }
      media.addEventListener('change', listener)
      return () => media.removeEventListener('change', listener)
    }
  }, [appTheme])

  useEffect(() => {
    const onPopState = (event: PopStateEvent) => {
      setTurn({ pages: [], backward: false })
      if (event.state) {
        setRoute(event.state)
      } else {
        setRoute(urlToRoute())
      }
    }

    window.addEventListener('popstate', onPopState)
    return () => window.removeEventListener('popstate', onPopState)
  }, [])

  useEffect(() => {
    const bootstrap = async () => {
      try {
        const siteRes = await getSiteSettings(true)
        if (siteRes.data.code === 200) {
          applyServerSettings(siteRes.data.data)
          setAIEnabled(!!siteRes.data.data.aiEnabled)
        }
      } catch (error) {
        console.error(error)
      }

      const token = useUserStore.getState().token
      if (!token) return

      try {
        const userRes = await getUserInfo()
        if (useUserStore.getState().token !== token) return
        if (userRes.data.code === 200) {
          useUserStore.getState().login(token, userRes.data.data)
        } else if (userRes.data.code === 403) {
          useUserStore.getState().logout()
        }
      } catch (error) {
        console.error(error)
      }
    }

    void bootstrap()
  }, [applyServerSettings])

  useEffect(() => {
    if (registerCodeSecondsLeft <= 0) return
    const id = window.setInterval(() => {
      setRegisterCodeSecondsLeft((seconds) => (seconds > 0 ? seconds - 1 : 0))
    }, 1000)
    return () => window.clearInterval(id)
  }, [registerCodeSecondsLeft])

  useEffect(() => {
    if (forgotCodeSecondsLeft <= 0) return
    const id = window.setInterval(() => {
      setForgotCodeSecondsLeft((seconds) => (seconds > 0 ? seconds - 1 : 0))
    }, 1000)
    return () => window.clearInterval(id)
  }, [forgotCodeSecondsLeft])

  const resetAuthState = () => {
    setMode('login')
    setLoginValue({ account: '', password: '' })
    setLoginErrors({})
    setLoginSubmitting(false)
    setRegisterValue({ email: '', code: '', password: '', confirmPassword: '' })
    setRegisterErrors({})
    setRegisterSubmitting(false)
    setRegisterCodeSecondsLeft(0)
    setRegisterCodeSending(false)
    setForgotValue({ email: '', code: '', password: '', confirmPassword: '' })
    setForgotErrors({})
    setForgotSubmitting(false)
    setForgotCodeSecondsLeft(0)
    setForgotCodeSending(false)
  }

  useEffect(() => {
    if (route.name !== 'auth') {
      resetAuthState()
    }
  }, [route.name])

  const returnHome = () => {
    setTurn({ pages: [], backward: false })
    setRoute({ name: 'home' })
    if (new URLSearchParams(window.location.search).has('page')) {
      window.history.replaceState(null, '', window.location.pathname)
    }
    document.documentElement.scrollTop = 0
  }

  const handleNavigate = (next: Route) => {
    if (island && !['admin', 'editor'].includes(next.name)) {
      if (next.name === 'home') return returnHome()
      if (routeToUrl(route) === routeToUrl(next)) return
      // Keep the visible page (and the parked car) in place while the next
      // chapter's code becomes available. Only committed turns enter history.
      startTransition(() => {
        setTurn({ pages: reading ? [...turn.pages, route] : [], backward: false })
        setRoute(next)
      })
      return
    }
    setTurn({ pages: [], backward: false })
    setRoute(next)
    if (next.name === 'article' && route.name === 'article') {
      window.history.replaceState({ ...window.history.state, ...next }, '', routeToUrl(next))
      return
    }
    window.history.pushState(
      next.name === 'article' ? { ...next, fromNotes: true } : next,
      '',
      next.name === 'home' ? window.location.pathname : routeToUrl(next),
    )
    if (next.name !== 'article' || route.name !== 'home') document.documentElement.scrollTop = 0
  }

  const previousPage = () => {
    const previous = turn.pages.at(-1)
    if (!previous) return returnHome()
    startTransition(() => {
      setTurn({ pages: turn.pages.slice(0, -1), backward: true })
      setRoute(previous)
    })
  }

  const switchPresentation = () => {
    setSkipFlight(true)
    setVisits([])
    setOverviewRequest(0)
    setPresentation(presentation === 'classic' ? 'island' : 'classic')
    returnHome()
  }

  const onLoginChange = (next: LoginFormValue) => {
    setLoginValue(next)
    setLoginErrors((prev) => ({
      ...prev,
      account: next.account !== loginValue.account ? undefined : prev.account,
      password: next.password !== loginValue.password ? undefined : prev.password,
    }))
  }

  const onRegisterChange = (next: RegisterFormValue) => {
    setRegisterValue(next)
    setRegisterErrors((prev) => ({
      ...prev,
      email: next.email !== registerValue.email ? undefined : prev.email,
      code: next.code !== registerValue.code ? undefined : prev.code,
      password: next.password !== registerValue.password ? undefined : prev.password,
      confirmPassword:
        next.confirmPassword !== registerValue.confirmPassword ? undefined : prev.confirmPassword,
    }))
  }

  const onForgotChange = (next: typeof forgotValue) => {
    setForgotValue(next)
    setForgotErrors((prev) => ({
      ...prev,
      email: next.email !== forgotValue.email ? undefined : prev.email,
      code: next.code !== forgotValue.code ? undefined : prev.code,
      password: next.password !== forgotValue.password ? undefined : prev.password,
      confirmPassword:
        next.confirmPassword !== forgotValue.confirmPassword ? undefined : prev.confirmPassword,
    }))
  }

  const onLoginSubmit = async () => {
    const nextErrors: LoginErrors = {}
    if (!loginValue.account.trim()) nextErrors.account = '请输入账号'
    if (!loginValue.password.trim()) nextErrors.password = '请输入密码'
    setLoginErrors(nextErrors)
    if (Object.keys(nextErrors).length > 0) return

    setLoginSubmitting(true)
    try {
      const res = await login({
        username: loginValue.account.trim(),
        password: loginValue.password,
      })
      if (res.data.code === 200) {
        useUserStore.getState().login(res.data.data.token, res.data.data.user)
        message.success('登录成功')
        handleNavigate({ name: 'home' })
      } else {
        message.error(res.data.message || '登录失败')
      }
    } catch (error) {
      console.error(error)
    } finally {
      setLoginSubmitting(false)
    }
  }

  const onModeChange = (next: AuthMode) => {
    document.documentElement.scrollTop = 0
    setMode(next)
    setLoginErrors({})
    setRegisterErrors({})
    setForgotErrors({})
  }

  const onOpenAuth = () => {
    setMode('login')
    handleNavigate({ name: 'auth' })
  }

  const onOpenRegister = () => {
    setMode('register')
    handleNavigate({ name: 'auth' })
  }

  const onLogout = () => {
    void (async () => {
      try {
        await logout()
      } catch (error) {
        console.error(error)
      } finally {
        useUserStore.getState().logout()
        useReadingStore.getState().clear()
        message.success('已退出登录')
        handleNavigate({ name: 'home' })
      }
    })()
  }

  const onRegisterRequestCode = () => {
    if (!isLikelyEmail(registerValue.email)) {
      setRegisterErrors((prev) => ({ ...prev, email: '请输入正确的邮箱地址' }))
      return
    }
    if (registerCodeSecondsLeft > 0 || registerCodeSending) return

    void (async () => {
      setRegisterCodeSecondsLeft(60)
      setRegisterCodeSending(true)
      try {
        const res = await sendRegisterCode({ email: registerValue.email.trim() })
        if (res.data.code === 200) {
          setRegisterErrors((prev) => ({ ...prev, email: undefined }))
          const debugCode = res.data.data?.debugCode
          message.success(
            debugCode ? `开发环境验证码：${debugCode}` : res.data.message || '验证码已发送',
          )
        } else {
          setRegisterCodeSecondsLeft(0)
          message.error(res.data.message || '验证码发送失败')
        }
      } catch (error) {
        setRegisterCodeSecondsLeft(0)
        console.error(error)
      } finally {
        setRegisterCodeSending(false)
      }
    })()
  }

  const onForgotRequestCode = () => {
    if (!isLikelyEmail(forgotValue.email)) {
      setForgotErrors((prev) => ({ ...prev, email: '请输入正确的邮箱地址' }))
      return
    }
    if (forgotCodeSecondsLeft > 0 || forgotCodeSending) return

    void (async () => {
      setForgotCodeSecondsLeft(60)
      setForgotCodeSending(true)
      try {
        const res = await sendResetPasswordCode({ email: forgotValue.email.trim() })
        if (res.data.code === 200) {
          setForgotErrors((prev) => ({ ...prev, email: undefined }))
          const debugCode = res.data.data?.debugCode
          message.success(
            debugCode ? `开发环境验证码：${debugCode}` : res.data.message || '验证码已发送',
          )
        } else {
          setForgotCodeSecondsLeft(0)
          message.error(res.data.message || '验证码发送失败')
        }
      } catch (error) {
        setForgotCodeSecondsLeft(0)
        console.error(error)
      } finally {
        setForgotCodeSending(false)
      }
    })()
  }

  const onRegisterSubmit = async () => {
    const nextErrors: RegisterErrors = {}
    if (!isLikelyEmail(registerValue.email)) nextErrors.email = '请输入正确的邮箱地址'
    if (registerValue.code.trim().length < 4) nextErrors.code = '请输入验证码'
    if (!registerValue.password.trim()) nextErrors.password = '请输入密码'
    if (registerValue.password !== registerValue.confirmPassword)
      nextErrors.confirmPassword = '两次输入的密码不一致'
    setRegisterErrors(nextErrors)
    if (Object.keys(nextErrors).length > 0) return

    setRegisterSubmitting(true)
    try {
      const res = await register({
        email: registerValue.email.trim(),
        code: registerValue.code.trim(),
        password: registerValue.password,
      })
      if (res.data.code === 200) {
        useUserStore.getState().login(res.data.data.token, res.data.data.user)
        message.success('注册成功')
        handleNavigate({ name: 'home' })
      } else {
        message.error(res.data.message || '注册失败')
      }
    } catch (error) {
      console.error(error)
    } finally {
      setRegisterSubmitting(false)
    }
  }

  const onForgotSubmit = async () => {
    const nextErrors: ForgotErrors = {}
    if (!isLikelyEmail(forgotValue.email)) nextErrors.email = '请输入正确的邮箱地址'
    if (forgotValue.code.trim().length < 4) nextErrors.code = '请输入验证码'
    if (!forgotValue.password.trim()) nextErrors.password = '请输入新密码'
    if (forgotValue.password !== forgotValue.confirmPassword)
      nextErrors.confirmPassword = '两次输入的密码不一致'
    setForgotErrors(nextErrors)
    if (Object.keys(nextErrors).length > 0) return

    setForgotSubmitting(true)
    try {
      const res = await resetPassword({
        email: forgotValue.email.trim(),
        code: forgotValue.code.trim(),
        password: forgotValue.password,
      })
      if (res.data.code === 200) {
        message.success('密码重置成功')
        setMode('login')
        setLoginValue({ account: forgotValue.email.trim(), password: '' })
        handleNavigate({ name: 'auth' })
      } else {
        message.error(res.data.message || '密码重置失败')
      }
    } catch (error) {
      console.error(error)
    } finally {
      setForgotSubmitting(false)
    }
  }

  const dark = reading ? islandDark : isDark
  const openArticle = (id: string) => handleNavigate({ name: 'article', params: { id } })
  const loading = (
    <div className="journalStatus" role="status">
      正在加载…
    </div>
  )
  const content = (
    <>
      {route.name === 'auth' && (
        <LoginPage
          onHome={() => handleNavigate({ name: 'home' })}
          mode={mode}
          loginValue={loginValue}
          loginErrors={loginErrors}
          loginSubmitting={loginSubmitting}
          onLoginChange={onLoginChange}
          onLoginSubmit={onLoginSubmit}
          registerValue={registerValue}
          registerErrors={registerErrors}
          registerSubmitting={registerSubmitting}
          registerStrength={registerStrength}
          registerCodeSecondsLeft={registerCodeSecondsLeft}
          registerCodeSending={registerCodeSending}
          onRegisterChange={onRegisterChange}
          onRegisterSubmit={onRegisterSubmit}
          onRegisterRequestCode={onRegisterRequestCode}
          forgotValue={forgotValue}
          forgotErrors={forgotErrors}
          forgotSubmitting={forgotSubmitting}
          forgotStrength={forgotStrength}
          forgotCodeSecondsLeft={forgotCodeSecondsLeft}
          forgotCodeSending={forgotCodeSending}
          onForgotChange={onForgotChange}
          onForgotSubmit={onForgotSubmit}
          onForgotRequestCode={onForgotRequestCode}
          onModeChange={onModeChange}
        />
      )}
      {route.name === 'editor' && (
        <ArticleEditorPage
          editId={route.params?.id}
          onBack={() =>
            window.history.state?.name === 'editor' ? window.history.back() : returnHome()
          }
          onPublished={(id) => {
            const next: Route = route.params?.id
              ? { name: 'admin', params: { tab: 'articles' } }
              : { name: 'article', params: { id } }
            window.history.replaceState(null, '', routeToUrl(next))
            setRoute(next)
          }}
        />
      )}
      {route.name === 'plaza' && (
        <PlazaPage
          visits={visits}
          onNavigate={handleNavigate}
          onOverview={() => {
            setOverviewRequest((v) => v + 1)
            returnHome()
          }}
        />
      )}

      {!island && (route.name === 'home' || route.name === 'article') && (
        <ClassicHome
          assistantHost={setAssistantHost}
          onNavigate={handleNavigate}
          id={route.name === 'article' ? route.params.id : undefined}
          onClose={() => (window.history.state?.fromNotes ? window.history.back() : returnHome())}
        />
      )}
      {(route.name === 'library' || route.name === 'experiments') && (
        <ShelfPage work={route.name === 'experiments'} onNavigate={handleNavigate} />
      )}
      {island && route.name === 'article' && (
        <ArticlePage
          onBack={island ? previousPage : undefined}
          key={route.params.id}
          id={route.params.id}
          onNavigate={handleNavigate}
        />
      )}
      {route.name === 'category' && (
        <CategoryPage
          onNavigate={handleNavigate}
          id={route.params.id}
          name={route.params.name}
          onArticleClick={openArticle}
        />
      )}
      {route.name === 'tag' && (
        <CategoryPage
          onNavigate={handleNavigate}
          tag
          id={route.params.id}
          name={route.params.name}
          onArticleClick={openArticle}
        />
      )}
      {route.name === 'user' && <UserPage tab={route.params?.tab} onNavigate={handleNavigate} />}
      {route.name === 'admin' && (
        <AdminPage
          onWrite={(id) =>
            handleNavigate(id ? { name: 'editor', params: { id } } : { name: 'editor' })
          }
          onRead={openArticle}
          onAIChange={setAIEnabled}
          tab={route.params?.tab}
          onHome={() =>
            window.history.state?.name === 'admin' ? window.history.back() : returnHome()
          }
          onTab={(tab) => {
            const next: Route = { name: 'admin', params: { tab } }
            window.history.replaceState(
              window.history.state?.name === 'admin' ? next : null,
              '',
              routeToUrl(next),
            )
            setRoute(next)
          }}
        />
      )}
      {route.name === 'search' && (
        <SearchPage
          query={route.params.query}
          onSearch={
            island ? (query) => handleNavigate({ name: 'search', params: { query } }) : undefined
          }
          onArticleClick={openArticle}
        />
      )}
      {route.name === 'archive' && <ArchivePage onArticleClick={openArticle} />}
      {route.name === 'notifications' &&
        (assistantOwner ? (
          <NotificationCenter key={assistantOwner} inbox={inbox} onNavigate={handleNavigate} />
        ) : (
          <div className="inboxLogin">
            <Button type="text" rootClassName="uiAction" onClick={onOpenAuth}>
              登录后查看消息
            </Button>
          </div>
        ))}
      {route.name === 'guestbook' && <GuestbookPage />}
      {route.name === 'about' && <AboutPage onNavigate={handleNavigate} />}
      {route.name === '404' && <NotFoundPage onNavigate={handleNavigate} />}
    </>
  )

  return (
    <ConfigProvider
      locale={zhCN}
      theme={{
        algorithm: dark ? theme.darkAlgorithm : theme.defaultAlgorithm,
        token: {
          colorPrimary: !island
            ? dark
              ? '#ff6680'
              : '#dc193d'
            : reading
              ? dark
                ? '#7de0c2'
                : '#12685e'
              : '#4f75ff',
          colorInfo: '#61d6ff',
          colorBgBase: !island ? (dark ? '#22242f' : '#fffcf8') : dark ? '#071427' : '#f3fafc',
          colorTextBase: !island
            ? dark
              ? '#faf9f6'
              : '#262523'
            : dark
              ? 'rgba(242, 248, 255, 0.96)'
              : 'rgba(16, 39, 63, 0.94)',
        },
      }}
    >
      <MessageProvider>
        <div className={island ? 'appViewport appViewport--home' : 'appViewport classic'}>
          {!island && <SakuraEffect />}
          {!['admin', 'editor', 'auth', '404'].includes(route.name) && (
            <Suspense fallback={null}>
              <Assistant
                key={assistantOwner ?? 'guest'}
                ai={aiEnabled}
                onMap={() => setMapRequest((n) => n + 1)}
                route={route}
                host={assistantHost}
                onNavigate={handleNavigate}
                island={island}
                dark={island ? islandDark : isDark}
              />
            </Suspense>
          )}
          {!island && !['admin', 'editor', 'auth'].includes(route.name) && (
            <NoteDock hidden={route.name === 'article'} onNavigate={handleNavigate} />
          )}
          {(island ||
            (route.name !== 'editor' && route.name !== 'auth' && route.name !== 'admin')) && (
            <NavBar
              inbox={inbox}
              favorites={route.name === 'user' && route.params?.tab === 'favorites'}
              current={island ? 'home' : route.name}
              onNavigate={handleNavigate}
              onOpenAuth={onOpenAuth}
              onOpenRegister={onOpenRegister}
              onLogout={onLogout}
              onSwitch={switchPresentation}
            />
          )}
          {island ? (
            <>
              <div className="appView">
                <Suspense
                  fallback={
                    reading ? (
                      loading
                    ) : (
                      <div className="islandBoot" role="status" aria-label="正在登岛" />
                    )
                  }
                >
                  <HomePage
                    unread={inbox.count}
                    onNavigate={handleNavigate}
                    onOpenAuth={onOpenAuth}
                    reading={reading}
                    landOnLoad={skipFlight}
                    onDarkChange={setIslandDark}
                    onVisits={setVisits}
                    mapRequest={mapRequest}
                    overviewRequest={overviewRequest}
                  />
                </Suspense>
              </div>
              <Suspense fallback={loading}>
                {reading && (
                  <IslandBook
                    assistantHost={setAssistantHost}
                    route={route}
                    dark={islandDark}
                    turn={turn}
                    onNavigate={handleNavigate}
                    onClose={returnHome}
                    onBack={previousPage}
                    onSwitch={switchPresentation}
                  >
                    {content}
                  </IslandBook>
                )}
              </Suspense>
            </>
          ) : (
            <div
              className={
                ['editor', 'admin', 'home', 'article'].includes(route.name)
                  ? 'appView'
                  : 'appView classicPages'
              }
              key={route.name === 'article' ? 'home' : route.name}
            >
              <Suspense fallback={loading}>{content}</Suspense>
            </div>
          )}
        </div>
      </MessageProvider>
    </ConfigProvider>
  )
}
