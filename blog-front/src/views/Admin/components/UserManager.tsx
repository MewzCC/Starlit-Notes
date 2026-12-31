import { Button, Checkbox, Form, Input, Select } from 'antd'
import { useCallback, useEffect, useRef, useState } from 'react'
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
        <Button
          type="text"
          rootClassName="uiAction"
          className="deskPrimary"
          onClick={() => setEditing('new')}
        >
          <PlusOutlined /> 新建用户
        </Button>
      </header>
      <Form
        className="deskTools userFilters"
        onFinish={() => {
          setQuery({ ...query, keyword: keyword.trim(), page: 1 })
        }}
      >
        <label className="userSearch">
          <SearchOutlined />
          <Input
            variant="borderless"
            type="search"
            aria-label="搜索用户"
            placeholder="搜索昵称、邮箱或用户 ID"
            value={keyword}
            onChange={(e) => setKeyword(e.target.value)}
          />
          <Button type="text" rootClassName="uiAction" htmlType="submit">
            搜索
          </Button>
        </label>
        <Select
          className="uiSelect"
          aria-label="筛选角色"
          value={query.role}
          onChange={(value: string) => setQuery({ ...query, role: value, page: 1 })}
          options={[
            { value: '', label: '全部角色' },
            { value: 'user', label: '普通用户' },
            { value: 'admin', label: '管理员' },
          ]}
        />
        <Select
          className="uiSelect"
          aria-label="筛选状态"
          value={query.status}
          onChange={(value: string) => setQuery({ ...query, status: value, page: 1 })}
          options={[
            { value: '', label: '全部状态' },
            { value: 'active', label: '正常' },
            { value: 'disabled', label: '已禁用' },
          ]}
        />
        <Button
          type="text"
          rootClassName="uiAction"
          aria-label="刷新用户"
          disabled={loading}
          onClick={refresh}
        >
          <ReloadOutlined spin={loading} />
        </Button>
      </Form>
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
                  <Button
                    type="text"
                    rootClassName="uiAction"
                    className="userEdit"
                    aria-label={'管理用户 ' + user.name}
                    onClick={() => setEditing(user)}
                  >
                    管理
                  </Button>
                  <Button
                    type="text"
                    rootClassName="uiAction"
                    className="userEdit"
                    aria-label={'修改密码 ' + user.name}
                    onClick={() => setPasswordUser(user)}
                  >
                    修改密码
                  </Button>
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
            <Button
              type="text"
              rootClassName="uiAction"
              disabled={loading || query.page <= 1}
              onClick={() => setQuery({ ...query, page: query.page - 1 })}
            >
              上一页
            </Button>
            <Button
              type="text"
              rootClassName="uiAction"
              disabled={loading || !data || query.page * query.pageSize >= data.total}
              onClick={() => setQuery({ ...query, page: query.page + 1 })}
            >
              下一页
            </Button>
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
  const submit = async () => {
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
      <Form className="userForm" onFinish={submit}>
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
              <Input
                variant="borderless"
                required
                maxLength={255}
                value={input.name}
                onChange={(e) => change({ name: e.target.value })}
                autoComplete="off"
              />
            </label>
            <label>
              登录邮箱
              <Input
                variant="borderless"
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
                <Input
                  variant="borderless"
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
                <Select
                  className="uiSelect"
                  aria-label="角色"
                  disabled={user?.protected}
                  value={input.role}
                  onChange={(value: string) => change({ role: value as UserInput['role'] })}
                  options={[
                    { value: 'user', label: '普通用户' },
                    { value: 'admin', label: '管理员' },
                  ]}
                />
              </label>
              <label>
                账号状态
                <Select
                  className="uiSelect"
                  aria-label="账号状态"
                  disabled={user?.protected}
                  value={input.status}
                  onChange={(value: string) => change({ status: value as UserInput['status'] })}
                  options={[
                    { value: 'active', label: '正常' },
                    { value: 'disabled', label: '已禁用' },
                  ]}
                />
              </label>
            </div>
            <label>
              简介
              <Input.TextArea
                variant="borderless"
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
                <Checkbox
                  className="userConfirm"
                  checked={confirmed}
                  onChange={(e) => setConfirmed(e.target.checked)}
                >
                  确认对「{input.name || '新用户'}」应用以上变更
                </Checkbox>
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
          <Button type="text" rootClassName="uiAction" disabled={busy} onClick={close}>
            取消
          </Button>
          <Button
            type="text"
            rootClassName="uiAction"
            className="deskPrimary"
            htmlType="submit"
            disabled={busy || (risky && !confirmed)}
          >
            {busy ? '保存中…' : user ? '保存修改' : '创建用户'}
          </Button>
        </footer>
      </Form>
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
  const submit = async () => {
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
      <Form className="userForm" onFinish={submit}>
        <div className="userFormBody">
          <fieldset disabled={busy}>
            <p>
              {user.name} · {user.email}
              <br />
              新密码保存后，原密码将无法用于登录，该用户所有已登录的会话将立即失效，必须使用新密码重新登录。
            </p>
            <label>
              新密码
              <Input
                variant="borderless"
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
              <Input
                variant="borderless"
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
            <Checkbox
              className="userConfirm"
              checked={confirmed}
              onChange={(e) => setConfirmed(e.target.checked)}
            >
              确认修改「{user.name}」的密码
            </Checkbox>
          </fieldset>
        </div>
        {error && (
          <p role="alert" className="userNotice">
            {error}
          </p>
        )}
        <footer>
          <Button type="text" rootClassName="uiAction" disabled={busy} onClick={close}>
            取消
          </Button>
          <Button
            type="text"
            rootClassName="uiAction"
            className="deskPrimary"
            htmlType="submit"
            disabled={busy || !confirmed}
          >
            {busy ? '保存中…' : '确认修改密码'}
          </Button>
        </footer>
      </Form>
    </DeskDialog>
  )
}
