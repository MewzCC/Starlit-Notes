import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { PlusOutlined, ReloadOutlined, SearchOutlined, TeamOutlined } from '@ant-design/icons'
import {
  getUsers,
  saveUser,
  changeUserPassword,
  type ManagedUser,
  type UserInput,
} from '../../../api/adminUsers'
import { useResource, errorText } from './useResource'
import { DeskDialog, LoadingState } from './WorkspaceUI'
import './user-manager.css'

const date = (value: string) => new Date(value).toLocaleString('zh-CN', { hour12: false })
export default function UserManager() {
  const [keyword, setKeyword] = useState('')
  const [query, setQuery] = useState({ keyword: '', role: '', status: '', page: 1, pageSize: 20 })
  const load = useCallback(() => getUsers(query), [query])
  const { data, loading, error, refresh } = useResource(load)
  const [editing, setEditing] = useState<ManagedUser | 'new'>()
  const [passwordUser, setPasswordUser] = useState<ManagedUser>()
  const [notice, setNotice] = useState('')
  useEffect(() => {
    if (!loading && data && query.page > 1 && (query.page - 1) * query.pageSize >= data.total)
      setQuery((q) => ({ ...q, page: Math.max(1, Math.ceil(data.total / q.pageSize)) }))
  }, [data, loading, query.page, query.pageSize])
  return (
    <section className="desk userDesk">
      <header className="deskHeading">
        <div>
          <h2>
            <TeamOutlined /> 用户管理
          </h2>
          <p>管理全平台账号、资料与访问权限。禁用账号后保留其内容。</p>
        </div>
        <button className="deskPrimary" onClick={() => setEditing('new')}>
          <PlusOutlined /> 新建用户
        </button>
      </header>
      <form
        className="deskTools userFilters"
        onSubmit={(e) => {
          e.preventDefault()
          setQuery({ ...query, keyword: keyword.trim(), page: 1 })
        }}
      >
        <label className="userSearch">
          <SearchOutlined />
          <input
            type="search"
            aria-label="搜索用户"
            placeholder="搜索昵称、邮箱或用户 ID"
            value={keyword}
            onChange={(e) => setKeyword(e.target.value)}
          />
          <button type="submit">搜索</button>
        </label>
        <select
          aria-label="筛选角色"
          value={query.role}
          onChange={(e) => setQuery({ ...query, role: e.target.value, page: 1 })}
        >
          <option value="">全部角色</option>
          <option value="user">普通用户</option>
          <option value="admin">管理员</option>
        </select>
        <select
          aria-label="筛选状态"
          value={query.status}
          onChange={(e) => setQuery({ ...query, status: e.target.value, page: 1 })}
        >
          <option value="">全部状态</option>
          <option value="active">正常</option>
          <option value="disabled">已禁用</option>
        </select>
        <button type="button" aria-label="刷新用户" disabled={loading} onClick={refresh}>
          <ReloadOutlined spin={loading} />
        </button>
      </form>
      {notice && (
        <p className="userNotice" role="status">
          {notice}
        </p>
      )}
      <section className="deskPanel userList" aria-label="用户列表" aria-busy={loading}>
        {error || loading ? (
          <LoadingState error={error} retry={refresh} />
        ) : !data?.list.length ? (
          <div className="deskEmpty">没有符合条件的用户</div>
        ) : (
          <>
            <div className="userRow userTableHeading" aria-hidden="true">
              <span>用户 / 联系方式</span>
              <span>角色与状态</span>
              <span>注册时间</span>
              <span>操作</span>
            </div>
            {data.list.map((user) => (
              <article className="userRow" key={user.id}>
                <div className="userIdentity">
                  <h3>{user.name}</h3>
                  <span>{user.email}</span>
                  <small>ID：{user.id}</small>
                </div>
                <div className="userBadges">
                  <span>{user.role === 'admin' ? '管理员' : '普通用户'}</span>
                  <span className={user.status === 'disabled' ? 'userDisabled' : ''}>
                    {user.status === 'active' ? '正常' : '已禁用'}
                  </span>
                  {user.protected && <small>受保护账号</small>}
                </div>
                <time dateTime={user.createdAt}>{date(user.createdAt)}</time>
                <div className="userActions">
                  <button
                    className="userEdit"
                    aria-label={'管理用户 ' + user.name}
                    onClick={() => setEditing(user)}
                  >
                    管理
                  </button>
                  <button
                    className="userEdit"
                    aria-label={'修改密码 ' + user.name}
                    onClick={() => setPasswordUser(user)}
                  >
                    修改密码
                  </button>
                </div>
              </article>
            ))}
          </>
        )}
        <footer className="userPagination">
          <span>
            {loading ? '正在加载…' : `共 ${data?.total ?? 0} 位用户`} · 第 {query.page} 页
          </span>
          <div>
            <button
              disabled={loading || query.page <= 1}
              onClick={() => setQuery({ ...query, page: query.page - 1 })}
            >
              上一页
            </button>
            <button
              disabled={loading || !data || query.page * query.pageSize >= data.total}
              onClick={() => setQuery({ ...query, page: query.page + 1 })}
            >
              下一页
            </button>
          </div>
        </footer>
      </section>
      {editing && (
        <UserEditor
          user={editing === 'new' ? undefined : editing}
          close={() => setEditing(undefined)}
          saved={() => {
            setEditing(undefined)
            setNotice(editing === 'new' ? '用户已创建' : '用户已更新')
            refresh()
          }}
        />
      )}
      {passwordUser && (
        <PasswordEditor
          user={passwordUser}
          close={() => setPasswordUser(undefined)}
          saved={() => {
            setPasswordUser(undefined)
            setNotice('密码已修改')
            refresh()
          }}
        />
      )}
    </section>
  )
}

function UserEditor({
  user,
  close,
  saved,
}: {
  user?: ManagedUser
  close: () => void
  saved: () => void
}) {
  const [input, setInput] = useState<UserInput>({
    name: user?.name ?? '',
    email: user?.email ?? '',
    role: user?.role ?? 'user',
    status: user?.status ?? 'active',
    bio: user?.bio ?? '',
  })
  const [busy, setBusy] = useState(false)
  const pending = useRef(false)
  const [error, setError] = useState('')
  const [confirmed, setConfirmed] = useState(false)
  const risky =
    input.role !== (user?.role ?? 'user') ||
    input.status !== (user?.status ?? 'active') ||
    (!!user && input.email.trim().toLowerCase() !== user.email)
  const change = (patch: Partial<UserInput>) => {
    setInput({ ...input, ...patch })
    setConfirmed(false)
  }
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (pending.current || (risky && !confirmed)) return
    pending.current = true
    setBusy(true)
    setError('')
    try {
      await saveUser(input, user?.id)
      saved()
    } catch (e) {
      setError(errorText(e))
    } finally {
      pending.current = false
      setBusy(false)
    }
  }
  return (
    <DeskDialog
      title={user ? '管理用户 · ' + user.name : '新建用户'}
      close={() => {
        if (!pending.current) close()
      }}
    >
      <form className="userForm" onSubmit={submit}>
        {user && (
          <p className="userDetails">
            注册：{date(user.createdAt)}
            <br />
            最近更新：{date(user.updatedAt)}
          </p>
        )}
        <div className="userFormBody">
          <fieldset disabled={busy}>
            <label>
              昵称
              <input
                required
                maxLength={255}
                value={input.name}
                onChange={(e) => change({ name: e.target.value })}
                autoComplete="off"
              />
            </label>
            <label>
              登录邮箱
              <input
                required
                type="email"
                maxLength={255}
                disabled={user?.protected}
                value={input.email}
                onChange={(e) => change({ email: e.target.value })}
                autoComplete="off"
              />
            </label>
            {!user && (
              <label>
                初始密码
                <input
                  required
                  type="password"
                  minLength={8}
                  maxLength={72}
                  autoComplete="new-password"
                  value={input.password ?? ''}
                  onChange={(e) => change({ password: e.target.value })}
                />
                <small>至少 8 个字符，最多 72 字节。请通过安全渠道交付账号。</small>
              </label>
            )}
            <div className="userFormPair">
              <label>
                角色
                <select
                  disabled={user?.protected}
                  value={input.role}
                  onChange={(e) => change({ role: e.target.value as UserInput['role'] })}
                >
                  <option value="user">普通用户</option>
                  <option value="admin">管理员</option>
                </select>
              </label>
              <label>
                账号状态
                <select
                  disabled={user?.protected}
                  value={input.status}
                  onChange={(e) => change({ status: e.target.value as UserInput['status'] })}
                >
                  <option value="active">正常</option>
                  <option value="disabled">已禁用</option>
                </select>
              </label>
            </div>
            <label>
              简介
              <textarea
                rows={3}
                maxLength={2000}
                value={input.bio}
                onChange={(e) => change({ bio: e.target.value })}
              />
            </label>
            {user?.protected && <p>当前管理员和站长账号的邮箱、角色与状态受保护。</p>}
            {user && <p>可关闭此窗口，点击列表中的“修改密码”设置新密码。</p>}
            {risky && (
              <div className="userWarning">
                <p>
                  {input.role === 'admin'
                    ? '管理员可以管理全站内容与配置。'
                    : '角色变更将在后续请求生效。'}
                  {input.status === 'disabled'
                    ? '禁用后，该账号无法登录，已有登录态也会被拦截。'
                    : '账号恢复正常后可重新使用。'}
                  {user && input.email.trim().toLowerCase() !== user.email
                    ? '修改邮箱将变更登录及密码找回地址。'
                    : ''}
                </p>
                <label className="userConfirm">
                  <input
                    type="checkbox"
                    checked={confirmed}
                    onChange={(e) => setConfirmed(e.target.checked)}
                  />
                  确认对「{input.name || '新用户'}」应用以上变更
                </label>
              </div>
            )}
          </fieldset>
        </div>
        {error && (
          <p role="alert" className="userNotice">
            {error}
          </p>
        )}
        <footer>
          <button type="button" disabled={busy} onClick={close}>
            取消
          </button>
          <button className="deskPrimary" type="submit" disabled={busy || (risky && !confirmed)}>
            {busy ? '保存中…' : user ? '保存修改' : '创建用户'}
          </button>
        </footer>
      </form>
    </DeskDialog>
  )
}

function PasswordEditor({
  user,
  close,
  saved,
}: {
  user: ManagedUser
  close: () => void
  saved: () => void
}) {
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [confirmed, setConfirmed] = useState(false)
  const [busy, setBusy] = useState(false)
  const pending = useRef(false)
  const [error, setError] = useState('')
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (pending.current || !confirmed) return
    if (Array.from(password).length < 8 || new TextEncoder().encode(password).length > 72) {
      setError('密码至少 8 个字符且不能超过 72 字节')
      return
    }
    if (password !== confirmPassword) {
      setError('两次输入的密码不一致')
      return
    }
    pending.current = true
    setBusy(true)
    setError('')
    try {
      await changeUserPassword(user.id, password, confirmPassword)
      saved()
    } catch (e) {
      setError(errorText(e))
    } finally {
      pending.current = false
      setBusy(false)
    }
  }
  return (
    <DeskDialog
      title={'修改密码 · ' + user.name}
      close={() => {
        if (!pending.current) close()
      }}
    >
      <form className="userForm" onSubmit={submit}>
        <div className="userFormBody">
          <fieldset disabled={busy}>
            <p>
              {user.name} · {user.email}
              <br />
              新密码保存后，原密码将无法用于登录，该用户所有已登录的会话将立即失效，必须使用新密码重新登录。
            </p>
            <label>
              新密码
              <input
                type="password"
                autoComplete="new-password"
                required
                minLength={8}
                maxLength={72}
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value)
                  setConfirmed(false)
                }}
              />
            </label>
            <small>至少 8 个字符，最多 72 字节。</small>
            <label>
              确认新密码
              <input
                type="password"
                autoComplete="new-password"
                required
                minLength={8}
                maxLength={72}
                value={confirmPassword}
                onChange={(e) => {
                  setConfirmPassword(e.target.value)
                  setConfirmed(false)
                }}
              />
            </label>
            <label className="userConfirm">
              <input
                type="checkbox"
                checked={confirmed}
                onChange={(e) => setConfirmed(e.target.checked)}
              />
              确认修改「{user.name}」的密码
            </label>
          </fieldset>
        </div>
        {error && (
          <p role="alert" className="userNotice">
            {error}
          </p>
        )}
        <footer>
          <button type="button" disabled={busy} onClick={close}>
            取消
          </button>
          <button className="deskPrimary" type="submit" disabled={busy || !confirmed}>
            {busy ? '保存中…' : '确认修改密码'}
          </button>
        </footer>
      </form>
    </DeskDialog>
  )
}
