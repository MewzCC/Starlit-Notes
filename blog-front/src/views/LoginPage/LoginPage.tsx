import { Button } from 'antd'
import AuthCard, {
  type AuthMode,
  type ForgotErrors,
  type ForgotFormValue,
  type LoginErrors,
  type LoginFormValue,
  type PasswordStrength,
  type RegisterErrors,
  type RegisterFormValue,
} from '../../components/AuthCard/AuthCard'
import { ArrowLeftOutlined } from '@ant-design/icons'
import { useSettingsStore } from '../../stores/settingsStore'
import NoteTheme from '../../components/Layout/NoteTheme'
import StationArt from '../Drive/StationArt'
import './login-page.css'

export type LoginPageProps = {
  onHome?: () => void
  mode: AuthMode

  loginValue: LoginFormValue
  loginErrors: LoginErrors
  loginSubmitting: boolean
  onLoginChange: (next: LoginFormValue) => void
  onLoginSubmit: () => void

  registerValue: RegisterFormValue
  registerErrors: RegisterErrors
  registerSubmitting: boolean
  registerStrength: PasswordStrength
  registerCodeSecondsLeft: number
  registerCodeSending: boolean
  onRegisterChange: (next: RegisterFormValue) => void
  onRegisterSubmit: () => void
  onRegisterRequestCode: () => void

  forgotValue: ForgotFormValue
  forgotErrors: ForgotErrors
  forgotSubmitting: boolean
  forgotStrength: PasswordStrength
  forgotCodeSecondsLeft: number
  forgotCodeSending: boolean
  onForgotChange: (next: ForgotFormValue) => void
  onForgotSubmit: () => void
  onForgotRequestCode: () => void

  onModeChange: (next: AuthMode) => void
}

/**
 * LoginPage
 *
 * - 纯 UI 组合组件：登录卡片布局
 * - 所有状态与交互通过 props 注入
 */
export default function LoginPage({
  onHome,
  mode,
  loginValue,
  loginErrors,
  loginSubmitting,
  onLoginChange,
  onLoginSubmit,
  registerValue,
  registerErrors,
  registerSubmitting,
  registerStrength,
  registerCodeSecondsLeft,
  registerCodeSending,
  onRegisterChange,
  onRegisterSubmit,
  onRegisterRequestCode,
  forgotValue,
  forgotErrors,
  forgotSubmitting,
  forgotStrength,
  forgotCodeSecondsLeft,
  forgotCodeSending,
  onForgotChange,
  onForgotSubmit,
  onForgotRequestCode,
  onModeChange,
}: LoginPageProps) {
  const classic = useSettingsStore((s) => s.presentation === 'classic')
  return (
    <div className="loginPageRoot">
      <Button
        type="text"
        rootClassName="uiAction"
        className="journalChip loginHome"
        onClick={onHome}
      >
        <ArrowLeftOutlined /> 返回首页
      </Button>
      {classic && <NoteTheme />}
      <main className="loginPageStage">
        {classic ? (
          <div
            className="coastArt"
            aria-hidden="true"
            onPointerMove={(e) => {
              const el = e.currentTarget
              const rect = el.getBoundingClientRect()
              el.style.setProperty('--dx', (0.5 - (e.clientX - rect.left) / rect.width) * 18 + 'px')
              el.style.setProperty('--dy', (0.5 - (e.clientY - rect.top) / rect.height) * 18 + 'px')
            }}
          >
            <span key={mode} className="coastFlight">
              ✈
            </span>
            <strong>Starlit Notes</strong>
          </div>
        ) : (
          <div className="loginIsland" aria-hidden="true">
            <div className="islandFigure">
              <span className="islandOrbit" />
              <StationArt
                id={mode === 'login' ? 'about' : mode === 'register' ? 'work' : 'guestbook'}
              />
            </div>
            <strong>
              Starlit <em>Notes</em>
            </strong>
          </div>
        )}
        <div className="loginDesk">
          {classic && (
            <div className="coastBrand">
              <img width="32" height="32" src="/starlit-96.png" alt="" />
              星夜随笔
            </div>
          )}
          {import.meta.env.DEV && import.meta.env.MODE === 'demo' && (
            <p className="loginDemoNotice">
              本地演示，请填写虚构账号和密码。
              {mode !== 'login' && ' 模拟验证码为 123456，不会发送邮件。'}
            </p>
          )}
          <AuthCard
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
        </div>
      </main>
    </div>
  )
}
