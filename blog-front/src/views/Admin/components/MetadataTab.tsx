import SiteDialog from '../../../components/SiteDialog'
import { Table, Button, Form, Input, Select } from 'antd'
import { useCallback, useEffect, useRef, useState } from 'react'
import { isAxiosError } from 'axios'
import {
  CloseOutlined,
  DeleteOutlined,
  EditOutlined,
  FolderOutlined,
  TagOutlined,
  PlusOutlined,
  ReloadOutlined,
  SearchOutlined,
} from '@ant-design/icons'
import { adminMetadata } from '../../../api/meta'
import type { Category, Tag } from '../../../types/api'
import './category-tab.css'

type Kind = keyof typeof adminMetadata
type Item = Category | Tag
type Action = { type: 'create' } | { type: 'rename' | 'delete'; item: Item }

function errorText(error: unknown) {
  if (isAxiosError(error)) return error.response?.data?.message || '请求失败，请检查连接后重试'
  return error instanceof Error ? error.message : '操作失败，请重试'
}

export default function MetadataTab({ kind }: { kind: Kind }) {
  const label = kind === 'tags' ? '标签' : '分类'
  const Icon = kind === 'tags' ? TagOutlined : FolderOutlined
  const [items, setItems] = useState<Item[]>([])
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<'all' | 'empty'>('all')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [action, setAction] = useState<Action>()
  const [notice, setNotice] = useState('')
  useEffect(() => {
    if (!notice) return
    const timer = window.setTimeout(() => setNotice(''), 2200)
    return () => window.clearTimeout(timer)
  }, [notice])
  const serial = useRef(0)
  const refresh = useCallback(async () => {
    const request = ++serial.current
    setLoading(true)
    setError('')
    try {
      const { data } = await adminMetadata[kind].list()
      if (data.code !== 200) throw new Error(data.message)
      if (request === serial.current) setItems(data.data)
    } catch (err) {
      if (request === serial.current) setError(errorText(err))
    } finally {
      if (request === serial.current) setLoading(false)
    }
  }, [kind])
  useEffect(() => {
    void refresh()
    window.addEventListener('focus', refresh)
    return () => window.removeEventListener('focus', refresh)
  }, [refresh])
  const empty = items.filter((c) => !c.count).length
  const visible = items.filter(
    (c) =>
      (filter === 'all' || !c.count) && c.name.toLowerCase().includes(query.trim().toLowerCase()),
  )
  const reset = () => {
    setQuery('')
    setFilter('all')
  }
  return (
    <section className="categoryAdmin">
      <header>
        <div>
          <h2>{label}管理</h2>
          <p>
            共 {items.length} 个{label}，
            {kind === 'tags'
              ? '已使用 ' + (items.length - empty) + ' 个'
              : '关联 ' + items.reduce((sum, c) => sum + c.count, 0) + ' 篇文章'}
            ，含未公开文章。
          </p>
        </div>
        <Button
          type="text"
          rootClassName="uiAction"
          className="catPrimary"
          onClick={() => setAction({ type: 'create' })}
        >
          <PlusOutlined aria-hidden />
          新建{label}
        </Button>
      </header>
      <div className="catControls">
        <div role="group" aria-label={'筛选' + label}>
          <Button
            type="text"
            rootClassName="uiAction"
            aria-pressed={filter === 'all'}
            onClick={() => setFilter('all')}
          >
            全部 <small>{items.length}</small>
          </Button>
          <Button
            type="text"
            rootClassName="uiAction"
            aria-pressed={filter === 'empty'}
            onClick={() => setFilter('empty')}
          >
            空{label} <small>{empty}</small>
          </Button>
        </div>
        <label>
          <SearchOutlined />
          <Input
            variant="borderless"
            type="search"
            aria-label={'搜索' + label}
            placeholder={'搜索' + label}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
        <Button
          type="text"
          rootClassName="uiAction"
          className="catRefresh"
          aria-label={'刷新' + label}
          title={'刷新' + label}
          disabled={loading}
          onClick={refresh}
        >
          <ReloadOutlined spin={loading} />
        </Button>
      </div>
      <div className="catList">
        {error ? (
          <div className="catStatus" role="alert">
            {error}
            <Button type="text" rootClassName="uiAction" onClick={refresh}>
              重新加载
            </Button>
          </div>
        ) : loading ? (
          <div className="catStatus" role="status">
            正在加载{label}…
          </div>
        ) : visible.length ? (
          <Table<Item>
            rowKey="id"
            dataSource={visible}
            pagination={false}
            tableLayout="fixed"
            columns={[
              {
                title: label + '名称',
                rowScope: 'row',
                render: (_, c) => (
                  <div>
                    <Icon aria-hidden />
                    <span>{c.name || '未分类'}</span>
                  </div>
                ),
              },
              { title: '文章数', dataIndex: 'count' },
              {
                title: '操作',
                render: (_, c) => (
                  <div>
                    <Button
                      type="text"
                      rootClassName="uiAction"
                      aria-label={'重命名 ' + c.name}
                      title="重命名"
                      onClick={() => setAction({ type: 'rename', item: c })}
                    >
                      <EditOutlined />
                      <span>重命名</span>
                    </Button>
                    <Button
                      type="text"
                      rootClassName="uiAction"
                      className="catDelete"
                      aria-label={'删除 ' + c.name}
                      title="删除"
                      onClick={() => setAction({ type: 'delete', item: c })}
                    >
                      <DeleteOutlined />
                      <span>删除</span>
                    </Button>
                  </div>
                ),
              },
            ]}
          />
        ) : (
          <div className="catStatus">
            {!items.length ? '还没有' + label + '，可以先新建一个。' : '没有符合条件的' + label}
            {!!items.length && (
              <Button type="text" rootClassName="uiAction" onClick={reset}>
                清除筛选
              </Button>
            )}
          </div>
        )}
      </div>
      <p className="catHint">
        空{label}可在写文章时选择，有公开文章后会显示在{kind === 'tags' ? '标签页' : '首页'}。
      </p>
      {import.meta.env.DEV && import.meta.env.MODE === 'demo' && (
        <p className="catHint">本地演示，刷新后恢复示例{label}。</p>
      )}
      {notice && !action && (
        <div className="catNotice" role="status">
          {notice}
        </div>
      )}
      {action && (
        <MetadataDialog
          kind={kind}
          action={action}
          items={items}
          close={() => setAction(undefined)}
          done={(text) => {
            setNotice(text)
            setAction(undefined)
            if (action.type !== 'delete') reset()
            void refresh()
          }}
        />
      )}
    </section>
  )
}

function MetadataDialog({
  kind,
  action,
  items,
  close,
  done,
}: {
  kind: Kind
  action: Action
  items: Item[]
  close: () => void
  done: (text: string) => void
}) {
  const { type } = action
  const api = adminMetadata[kind]
  const label = kind === 'tags' ? '标签' : '分类'
  const item = action.type === 'create' ? undefined : action.item
  const dialog = useRef<HTMLDivElement>(null)
  const [name, setName] = useState(item?.name ?? '')
  const [target, setTarget] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const transferring = type === 'delete' && !!item?.count
  const title = (type === 'create' ? '新建' : type === 'rename' ? '重命名' : '删除') + label
  const submit = async () => {
    if (busy) return
    const value = name.trim()
    if (type !== 'delete') {
      if (!value) return setError('请输入' + label + '名称')
      if (kind === 'tags' && /[,，]/.test(value)) return setError('标签名称不能包含逗号')
      if (items.some((c) => c.id !== item?.id && c.name.toLowerCase() === value.toLowerCase()))
        return setError('该' + label + '已存在')
    }
    if (transferring && !target) return setError('请选择接收' + label)
    setBusy(true)
    try {
      const { data } = await (action.type === 'create'
        ? api.create(value)
        : action.type === 'rename'
          ? api.rename(action.item.id, value)
          : api.remove(action.item.id, target))
      if (data.code !== 200) throw new Error(data.message)
      done(
        type === 'create'
          ? label + '已创建'
          : type === 'rename'
            ? label + '名称已更新'
            : transferring
              ? kind === 'tags'
                ? '标签已合并，原标签已删除'
                : '文章已转移，原分类已删除'
              : label + '已删除',
      )
    } catch (err) {
      setError(errorText(err))
      setBusy(false)
    }
  }
  useEffect(() => {
    const el = dialog.current!
    el.querySelector('input')?.select()
  }, [])
  return (
    <SiteDialog
      label={title}
      className="catDialog"
      ref={dialog}
      busy={busy}
      onCancel={close}
      maskClosable
    >
      <Form onFinish={submit}>
        <header>
          <h3>{title}</h3>
          <Button
            type="text"
            rootClassName="uiAction"
            disabled={busy}
            aria-label="关闭"
            onClick={close}
          >
            <CloseOutlined />
          </Button>
        </header>
        {type === 'delete' ? (
          <>
            <p>
              确定删除「{item?.name || '未分类'}」吗？
              {transferring
                ? kind === 'tags'
                  ? '将在 ' +
                    item?.count +
                    ' 篇文章中替换此标签。已有接收标签的文章会自动去重，其他标签不变。'
                  : '该分类下的 ' + item?.count + ' 篇文章将全部转移，文章内容和发布状态保持不变。'
                : '这个' + label + '下没有文章。'}
            </p>
            {transferring &&
              (items.length > 1 ? (
                <label>
                  接收{label}
                  <Select
                    className="uiSelect"
                    aria-label={'接收' + label}
                    value={target}
                    disabled={busy}
                    onChange={(value: string) => {
                      setTarget(value)
                      setError('')
                    }}
                    options={[
                      { value: '', label: '请选择其他' + label },
                      ...items
                        .filter((c) => c.id !== item?.id)
                        .map((c) => ({ value: c.id, label: c.name })),
                    ]}
                  />
                </label>
              ) : (
                <p>请先新建一个{label}来接收这些文章。</p>
              ))}
          </>
        ) : (
          <>
            <label>
              {label}名称
              <Input
                variant="borderless"
                value={name}
                disabled={busy}
                maxLength={255}
                placeholder={'输入' + label + '名称'}
                onChange={(e) => {
                  setName(e.target.value)
                  setError('')
                }}
              />
            </label>
            {type === 'rename' && !!item?.count && (
              <p>
                将同步更新该{label}下的 {item.count} 篇文章。
              </p>
            )}
          </>
        )}
        {error && (
          <p className="catError" role="alert">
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
            htmlType="submit"
            className="catPrimary"
            disabled={
              busy || (transferring && !target) || (type === 'rename' && name.trim() === item?.name)
            }
          >
            {busy
              ? '正在保存…'
              : type === 'create'
                ? '创建'
                : type === 'rename'
                  ? '保存'
                  : transferring
                    ? kind === 'tags'
                      ? '合并并删除'
                      : '转移并删除'
                    : '确认删除'}
          </Button>
        </footer>
      </Form>
    </SiteDialog>
  )
}
