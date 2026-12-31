import SiteDialog from '../../components/SiteDialog'
import { Button, Checkbox, Form, Input, type InputRef } from 'antd'
import { useEffect, useRef, useState } from 'react'
import { CloseOutlined, FolderOutlined, PlusOutlined } from '@ant-design/icons'
import { readingAPI, type Folder, type FolderList } from '../../api/reading'
import './folders.css'

type Props = {
  article?: { id: string; title: string }
  close: (changed: boolean, deleted: string[]) => void
  onUnfavorite?: () => void
}
export default function FolderDialog({ article, close, onUnfavorite }: Props) {
  const dialog = useRef<HTMLDivElement>(null)
  const [groups, setGroups] = useState<FolderList>()
  const [selected, setSelected] = useState<string[]>([])
  const [editing, setEditing] = useState<Folder>()
  const [deleting, setDeleting] = useState<Folder>()
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [attempt, retry] = useState(0)
  const changed = useRef(false)
  const removed = useRef<string[]>([])
  const field = useRef<InputRef>(null)
  const id = article?.id
  useEffect(() => {
    let live = true
    setError('')
    Promise.all([readingAPI.folders(), id ? readingAPI.state(id) : undefined])
      .then(([list, state]) => {
        if (live) {
          setGroups(list)
          setSelected(state?.folderIds ?? [])
        }
      })
      .catch(() => {
        if (live) setError('分组加载失败')
      })
    return () => {
      live = false
    }
  }, [id, attempt])
  function exit() {
    if (!busy) close(changed.current, removed.current)
  }
  function edit(g?: Folder) {
    setEditing(g)
    setName(g?.name ?? '')
    setError('')
    field.current?.focus()
  }
  async function run(task: () => Promise<void>, conflict = '已有同名分组，请换个名称') {
    if (busy) return
    const focus = document.activeElement
    setBusy(true)
    setError('')
    try {
      await task()
      changed.current = true
    } catch (e) {
      const status = (e as { status?: number }).status
      setError(
        status === 409
          ? conflict
          : status === 404
            ? '分组或文章已失效，请刷新'
            : '保存失败，请重试',
      )
    } finally {
      setBusy(false)
      requestAnimationFrame(() => {
        if (dialog.current?.isConnected && !dialog.current.contains(document.activeElement)) {
          if (focus instanceof HTMLElement && dialog.current.contains(focus)) focus.focus()
          else field.current?.focus()
        }
      })
    }
  }
  function submit() {
    const value = name.trim()
    if (!groups) return
    if (!value || Array.from(value).length > 30 || ['全部', '未分组'].includes(value)) {
      setError('请输入 1 至 30 个字，不能使用「全部」或「未分组」')
      return
    }
    void run(async () => {
      const saved = await readingAPI.saveFolder(value, editing?.id)
      const items = editing
        ? groups.items.map((g) => (g.id === saved.id ? { ...g, name: saved.name } : g))
        : [...groups.items, { ...saved, count: 0 }]
      setGroups({ ...groups, items })
      setName('')
      setEditing(undefined)
      if (id && !editing) {
        changed.current = true
        try {
          await readingAPI.membership(saved.id, id, true)
        } catch {
          setError('分组已创建，未能确认文章已加入，请刷新后检查')
          return
        }
        setSelected([...selected, saved.id])
        setGroups({
          ...groups,
          items: items.map((g) => (g.id === saved.id ? { ...g, count: 1 } : g)),
        })
      }
    })
  }
  function toggle(g: Folder) {
    if (!groups || !id) return
    const add = !selected.includes(g.id)
    void run(async () => {
      setSelected(add ? [...selected, g.id] : selected.filter((x) => x !== g.id))
      try {
        await readingAPI.membership(g.id, id, add)
      } catch (error) {
        setSelected(selected)
        throw error
      }
      setGroups({
        ...groups,
        items: groups.items.map((item) =>
          item.id === g.id ? { ...item, count: item.count + (add ? 1 : -1) } : item,
        ),
      })
    }, '请确认文章仍在收藏中')
  }
  function remove() {
    if (!groups || !deleting) return
    void run(async () => {
      await readingAPI.deleteFolder(deleting.id)
      removed.current.push(deleting.id)
      setGroups({ ...groups, items: groups.items.filter((g) => g.id !== deleting.id) })
      setDeleting(undefined)
    })
  }
  return (
    <SiteDialog
      ref={dialog}
      label={deleting ? '删除分组' : article ? '整理收藏' : '管理分组'}
      className="folderDialog"
      busy={busy}
      onCancel={() => {
        if (deleting) setDeleting(undefined)
        else if (editing) edit()
        else exit()
      }}
    >
      <div className="folderHead">
        <h2 id="folder-heading">{deleting ? '删除分组' : article ? '整理收藏' : '管理分组'}</h2>
        <Button
          type="text"
          rootClassName="uiAction"
          aria-label="关闭分组窗口"
          disabled={busy}
          onClick={exit}
        >
          <CloseOutlined />
        </Button>
      </div>
      {deleting ? (
        <>
          <p>
            确定删除「{deleting.name}」？组内 {deleting.count} 篇文章仍会保留在收藏中。
          </p>
          <div className="folderFoot">
            <Button
              type="text"
              rootClassName="uiAction"
              disabled={busy}
              onClick={() => setDeleting(undefined)}
            >
              取消
            </Button>
            <Button
              type="text"
              rootClassName="uiAction"
              className="folderPrimary"
              disabled={busy}
              onClick={remove}
            >
              确认删除
            </Button>
          </div>
        </>
      ) : groups ? (
        <>
          {article && (
            <>
              <strong className="folderArticle">{article.title}</strong>
              <p>可选择多个分组，勾选后自动保存。</p>
            </>
          )}
          <Form
            className="folderForm"
            onFinish={() => {
              submit()
            }}
          >
            <Input
              variant="borderless"
              ref={field}
              aria-label="分组名称"
              value={name}
              disabled={busy}
              onChange={(e) => setName(e.target.value)}
              placeholder={editing ? '新的分组名称' : '新分组名称'}
            />
            {editing && (
              <Button type="text" rootClassName="uiAction" disabled={busy} onClick={() => edit()}>
                取消
              </Button>
            )}
            <Button
              type="text"
              rootClassName="uiAction"
              htmlType="submit"
              className="folderPrimary"
              disabled={busy}
            >
              {!editing && <PlusOutlined />}
              {editing ? '保存' : article ? '新建并加入' : '新建'}
            </Button>
          </Form>
          <div className="folderList">
            {!groups.items.length && <p>还没有自定义分组</p>}
            {groups.items.map((g) => (
              <div key={g.id} className="folderRow">
                {article ? (
                  <Checkbox
                    disabled={busy}
                    checked={selected.includes(g.id)}
                    onChange={() => toggle(g)}
                  >
                    <span>{g.name}</span>
                    <small>{g.count} 篇</small>
                  </Checkbox>
                ) : (
                  <>
                    <FolderOutlined />
                    <span>
                      {g.name} <small>{g.count} 篇</small>
                    </span>
                    <Button
                      type="text"
                      rootClassName="uiAction"
                      disabled={busy}
                      onClick={() => edit(g)}
                    >
                      改名
                    </Button>
                    <Button
                      type="text"
                      rootClassName="uiAction"
                      disabled={busy || !!editing}
                      onClick={() => {
                        setError('')
                        setDeleting(g)
                      }}
                    >
                      删除
                    </Button>
                  </>
                )}
              </div>
            ))}
          </div>
          <div className="folderFoot">
            {onUnfavorite && (
              <Button
                type="text"
                rootClassName="uiAction"
                className="folderUnfavorite"
                disabled={busy}
                onClick={onUnfavorite}
              >
                取消收藏
              </Button>
            )}
            <Button type="text" rootClassName="uiAction" disabled={busy} onClick={exit}>
              完成
            </Button>
          </div>
        </>
      ) : (
        !error && <p role="status">正在加载分组…</p>
      )}
      {error && (
        <div role="alert">
          {error}{' '}
          <Button
            type="text"
            rootClassName="uiAction"
            onClick={() => {
              setDeleting(undefined)
              retry((n) => n + 1)
            }}
          >
            刷新
          </Button>
        </div>
      )}
    </SiteDialog>
  )
}
