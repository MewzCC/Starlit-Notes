import SiteDialog from '../../components/SiteDialog'
import { Modal, Button, Input, type InputRef } from 'antd'
import type { TextAreaRef } from 'antd/es/input/TextArea'
import { useDeferredValue, useEffect, useRef, useState, type ReactNode } from 'react'
import {
  ArrowLeftOutlined,
  CheckCircleOutlined,
  CloseOutlined,
  CloudUploadOutlined,
  DeleteOutlined,
  DownloadOutlined,
  EditOutlined,
  EyeOutlined,
  FolderOpenOutlined,
  PlusOutlined,
  SendOutlined,
  SettingOutlined,
  LayoutOutlined,
} from '@ant-design/icons'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import rehypeHighlight from 'rehype-highlight'
import 'highlight.js/styles/atom-one-dark.css'
import { getPost, updatePost } from '../../api/workspace'
import { createArticle } from '../../api/article'
import { useUserStore } from '../../stores/userStore'
import { message } from '../../components/Message/MessageProvider'
import NoteTheme from '../../components/Layout/NoteTheme'
import MarkdownToolbar, { type MarkdownFormat } from './MarkdownToolbar'
import { formatSelection } from './formatSelection'
import ArticleSettings from './ArticleSettings'
import { blankDraft, prepareArticle, readDrafts, useDrafts, type Draft } from './drafts'
import type { CreateArticleRequest } from '../../types/api'
import '../Article/article-page.css'
import './article-editor.css'

type Props = {
  editId?: string
  initial?: Draft
  onBack: () => void
  onPublished: (id: string) => void
}
const demo = import.meta.env.DEV && import.meta.env.MODE === 'demo'
const modes = [
  ['write', '写作', <EditOutlined />],
  ['split', '分屏', <LayoutOutlined />],
  ['preview', '预览', <EyeOutlined />],
] as const

function Panel({
  title,
  close,
  children,
}: {
  title: string
  close: () => void
  children: ReactNode
}) {
  return (
    <SiteDialog label={title} className="writeDialog" onCancel={close} maskClosable>
      <section>
        <header>
          <h2>{title}</h2>
          <Button type="text" rootClassName="uiAction" aria-label="关闭" onClick={close}>
            <CloseOutlined />
          </Button>
        </header>
        {children}
      </section>
    </SiteDialog>
  )
}

export default function ArticleEditorPage(props: Props) {
  const account = useUserStore((s) => s.userInfo)
  const [original, setOriginal] = useState<Draft>()
  const [failed, setFailed] = useState(false)
  const id = props.editId
  useEffect(() => {
    if (!id) return
    let live = true
    getPost(id)
      .then((a) => {
        if (live)
          setOriginal({
            id,
            updated: 0,
            title: a.title,
            category: a.category || '',
            summary: a.summary,
            tags: a.tags,
            content: a.content,
            cover: a.cover || '',
          })
      })
      .catch(() => {
        if (live) setFailed(true)
      })
    return () => {
      live = false
    }
  }, [id])
  if (id && original?.id !== id)
    return (
      <div className="writer">
        <div className="writeHeader">
          <Button type="text" rootClassName="uiAction" onClick={props.onBack}>
            返回
          </Button>
          {failed ? '无法读取文章，请检查权限或文章是否存在' : '正在打开文章…'}
        </div>
      </div>
    )
  const prefix =
    (id ? 'starlit:revision:' + id + ':' : 'starlit:draft:') +
    (demo ? 'demo' : account ? 'user:' + account.id : 'guest') +
    ':'
  return (
    <Writer
      key={prefix}
      {...props}
      initial={original}
      prefix={prefix}
      canPublish={demo || !!account?.roles?.includes('admin')}
    />
  )
}

function Writer({
  editId,
  initial,
  onBack,
  onPublished,
  prefix,
  canPublish,
}: Props & { prefix: string; canPublish: boolean }) {
  const { draft, save, update, status, select, remove } = useDrafts(prefix, initial)
  const [mode, setMode] = useState<(typeof modes)[number][0]>('write')
  const [settings, setSettings] = useState(false)
  const [library, setLibrary] = useState<Draft[]>()
  const [review, setReview] = useState<CreateArticleRequest>()
  const [sending, setSending] = useState(false)
  const [discard, setDiscard] = useState<string>()
  const title = useRef<InputRef>(null)
  const body = useRef<TextAreaRef>(null)
  const [modal, context] = Modal.useModal()
  const editor = useRef<HTMLDivElement>(null)
  const preview = useDeferredValue(draft.content)
  const count = draft.content.replace(/\s/g, '').length
  const [small, setSmall] = useState(() => matchMedia('(max-width: 900px)').matches)
  const view = small && mode === 'split' ? 'write' : mode
  const mounted = useRef(false)
  useEffect(() => {
    mounted.current = true
    const viewport = window.visualViewport
    const resize = () => {
      if (viewport && viewport.scale === 1)
        editor.current?.style.setProperty('--writer-height', viewport.height + 'px')
    }
    resize()
    viewport?.addEventListener('resize', resize)
    const media = matchMedia('(max-width: 900px)')
    const change = () => {
      setSmall(media.matches)
      setSettings(false)
    }
    media.addEventListener('change', change)
    return () => {
      mounted.current = false
      viewport?.removeEventListener('resize', resize)
      media.removeEventListener('change', change)
    }
  }, [])
  const manualSave = () => {
    if (status === 'empty') return message.info('写点内容后就可以保存草稿了')
    if (save()) message.success('草稿已保存到当前浏览器')
    else message.error('无法保存，请导出 Markdown 备份正文')
  }
  useEffect(() => {
    const keys = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault()
        manualSave()
      }
      if (e.key === 'Escape' && settings) setSettings(false)
    }
    document.addEventListener('keydown', keys)
    return () => document.removeEventListener('keydown', keys)
  })
  const format = (type: MarkdownFormat) => {
    const el = body.current?.resizableTextArea?.textArea
    if (!el) return
    const result = formatSelection(type, draft.content, el.selectionStart, el.selectionEnd)
    update({ content: result.content })
    requestAnimationFrame(() => {
      el.focus()
      el.setSelectionRange(result.start, result.end)
    })
  }
  const exportFile = () => {
    const link = document.createElement('a')
    link.download = (draft.title.trim() || '未命名文章') + '.md'
    link.href = URL.createObjectURL(
      new Blob([(draft.title ? '# ' + draft.title + '\n\n' : '') + draft.content], {
        type: 'text/markdown;charset=utf-8',
      }),
    )
    link.click()
    window.setTimeout(() => URL.revokeObjectURL(link.href), 1000)
  }
  const showDrafts = () => {
    if (!save()) return message.error('请先导出正文，或移除过大的封面后重试')
    try {
      setLibrary(readDrafts(prefix))
    } catch {
      message.error('浏览器禁止读取本地草稿')
    }
  }
  const load = (item: Draft) => {
    if (!select(item)) return
    setMode('write')
    setLibrary(undefined)
    setDiscard(undefined)
    requestAnimationFrame(() => title.current?.focus())
  }
  const check = () => {
    try {
      setReview(prepareArticle(draft))
      if (!save() && demo) {
        setReview(undefined)
        message.error('本地保存失败，请先导出正文或移除过大的封面')
      }
    } catch (error) {
      message.error((error as Error).message)
      if (!draft.title.trim() || !draft.content.trim()) {
        setMode('write')
        requestAnimationFrame(() =>
          !draft.title.trim() ? title.current?.focus() : body.current?.focus(),
        )
      } else if (small) setSettings(true)
    }
  }
  const publish = async () => {
    if (!canPublish || !review || sending) return
    setSending(true)
    try {
      const { data } = await (editId ? updatePost(editId, review) : createArticle(review))
      if (!mounted.current) return
      if (data.code !== 200 || !data.data?.id) {
        setReview(undefined)
        message.error(data.message || '发布失败，请重试')
        return
      }
      if (!demo || editId) {
        try {
          remove(draft.id)
        } catch {
          message.warning('文章已发布，本地草稿未能清除')
        }
      }
      message.success(editId ? '文章已更新' : demo ? '已模拟发布，草稿仍保存在本机' : '文章已发布')
      onPublished(data.data.id)
    } catch {
      setReview(undefined)
    } finally {
      setSending(false)
    }
  }
  const sidebar = (
    <ArticleSettings
      key={draft.id}
      canPublish={canPublish}
      draft={draft}
      update={update}
      onClose={() => setSettings(false)}
    />
  )
  const saved =
    status === 'error'
      ? '保存失败，请导出'
      : status === 'dirty'
        ? '正在保存…'
        : status === 'saved'
          ? '已保存到本机'
          : '本地草稿'
  return (
    <div className="writer" ref={editor}>
      {context}
      <header className="writeHeader">
        <div className="writeIdentity">
          <Button
            type="text"
            rootClassName="uiAction"
            aria-label="返回"
            onClick={() => {
              if (save()) onBack()
              else
                modal.confirm({
                  title: '本地保存失败，确定放弃本次修改？',
                  okText: '放弃修改',
                  okButtonProps: { danger: true },
                  onOk: onBack,
                })
            }}
          >
            <ArrowLeftOutlined />
          </Button>
          <strong>{editId ? '编辑文章' : '写文章'}</strong>
          <Button
            type="text"
            rootClassName="uiAction"
            className="writeSave"
            data-status={status}
            title="保存草稿 · Ctrl+S"
            aria-label="保存草稿"
            onClick={manualSave}
          >
            {status === 'saved' ? <CheckCircleOutlined /> : <CloudUploadOutlined />}
            <span>{saved}</span>
          </Button>
        </div>
        <nav className="writeModes" aria-label="编辑视图">
          {modes.map(([value, label, icon]) =>
            small && value === 'split' ? null : (
              <Button
                type="text"
                rootClassName="uiAction"
                key={value}
                aria-label={label}
                aria-pressed={view === value}
                onClick={() => setMode(value)}
              >
                {icon}
                {label}
              </Button>
            ),
          )}
        </nav>
        <div className="writeActions">
          <NoteTheme />
          {!editId && (
            <Button type="text" rootClassName="uiAction" onClick={showDrafts} aria-label="草稿箱">
              <FolderOpenOutlined />
              <span>草稿箱</span>
            </Button>
          )}
          <Button
            type="text"
            rootClassName="uiAction"
            onClick={exportFile}
            aria-label="导出 Markdown"
            title="导出 Markdown"
          >
            <DownloadOutlined />
          </Button>
          <Button
            type="text"
            rootClassName="uiAction"
            className="writeMobile"
            onClick={() => setSettings(true)}
            aria-label="发布设置"
          >
            <SettingOutlined />
          </Button>
          {canPublish && (
            <Button
              type="text"
              rootClassName="uiAction"
              className="writePrimary"
              aria-label={editId ? '保存修改' : '发布'}
              onClick={check}
            >
              <SendOutlined />
              {editId ? '保存修改' : '发布'}
            </Button>
          )}
        </div>
      </header>
      <div className="writeLayout">
        <main className={'writeSheet mode-' + view}>
          <Input
            variant="borderless"
            className="writeTitle"
            ref={title}
            aria-label="文章标题"
            value={draft.title}
            onChange={(e) => update({ title: e.target.value })}
            maxLength={200}
            placeholder="输入文章标题"
          />
          {view !== 'preview' && <MarkdownToolbar onFormat={format} />}
          <div className="writePanes">
            {view !== 'preview' && (
              <Input.TextArea
                variant="borderless"
                key={draft.id}
                className="writeBody"
                aria-label="文章正文"
                ref={body}
                value={draft.content}
                onChange={(e) => update({ content: e.target.value })}
                placeholder="从这里开始写，支持 Markdown…"
                onKeyDown={(e) => {
                  if ((e.ctrlKey || e.metaKey) && !e.nativeEvent.isComposing) {
                    const type = (
                      { b: 'bold', i: 'italic', k: 'link' } as Record<string, MarkdownFormat>
                    )[e.key.toLowerCase()]
                    if (type) {
                      e.preventDefault()
                      format(type)
                    }
                  }
                }}
              />
            )}
            {view !== 'write' && (
              <article className="writePreview journalMarkdown" aria-label="文章预览">
                {view === 'preview' && draft.cover && (
                  <img className="writePreviewCover" alt="文章封面" src={draft.cover} />
                )}
                {preview ? (
                  <ReactMarkdown remarkPlugins={[remarkGfm]} rehypePlugins={[rehypeHighlight]}>
                    {preview}
                  </ReactMarkdown>
                ) : (
                  <p className="writeHint">写下正文后，这里会显示排版效果。</p>
                )}
              </article>
            )}
          </div>
          <footer>
            <span>
              {count.toLocaleString()} 字 · 约 {Math.ceil(count / 400)} 分钟阅读
            </span>
            <Button
              type="text"
              rootClassName="uiAction"
              className="writeMobile"
              onClick={manualSave}
              data-status={status}
            >
              {saved}
            </Button>
            <span className="writeDesktop">
              {status === 'error'
                ? saved
                : demo
                  ? '本地演示 · 发布仅在本次浏览可见'
                  : canPublish
                    ? 'Markdown'
                    : '仅管理员可发布，可在本机写作和导出'}
            </span>
          </footer>
        </main>
        {settings && (
          <Button
            type="text"
            rootClassName="uiAction"
            className="writeScrim"
            aria-label="收起设置"
            onClick={() => setSettings(false)}
          />
        )}
        <aside className={'writeSettings' + (settings ? ' isOpen' : '')} aria-label="文章设置">
          {sidebar}
        </aside>
      </div>
      {library && (
        <Panel
          title="本地草稿箱"
          close={() => {
            setLibrary(undefined)
            setDiscard(undefined)
          }}
        >
          <p>草稿只保存在当前浏览器。清除网站数据前，请导出重要文章。</p>
          <Button
            type="text"
            rootClassName="uiAction"
            className="writeNew"
            aria-label="新建文章"
            onClick={() => load(blankDraft())}
          >
            <PlusOutlined />
            新建文章
          </Button>
          {library.map((item) => (
            <div className="writeDraft" key={item.id}>
              <Button type="text" rootClassName="uiAction" onClick={() => load(item)}>
                {item.cover && <img src={item.cover} alt="" />}
                <span>
                  <strong>{item.title || '未命名文章'}</strong>
                  <small>
                    {new Date(item.updated).toLocaleString('zh-CN')}{' '}
                    {item.id === draft.id ? ' · 当前编辑' : ''}
                  </small>
                </span>
              </Button>
              {discard === item.id ? (
                <>
                  <Button
                    type="text"
                    rootClassName="uiAction"
                    onClick={() => setDiscard(undefined)}
                  >
                    取消
                  </Button>
                  <Button
                    type="text"
                    rootClassName="uiAction"
                    className="writeDanger"
                    onClick={() => {
                      try {
                        remove(item.id)
                        setLibrary(library.filter((d) => d.id !== item.id))
                        setDiscard(undefined)
                      } catch {
                        message.error('删除失败')
                      }
                    }}
                  >
                    确认删除
                  </Button>
                </>
              ) : (
                <Button
                  type="text"
                  rootClassName="uiAction"
                  aria-label="删除草稿"
                  onClick={() => setDiscard(item.id)}
                >
                  <DeleteOutlined />
                </Button>
              )}
            </div>
          ))}
        </Panel>
      )}
      {review && (
        <Panel
          title={editId ? '更新文章' : demo ? '模拟发布' : '确认发布'}
          close={() => {
            if (!sending) setReview(undefined)
          }}
        >
          {review.cover && <img src={review.cover} className="writeReviewCover" alt="文章封面" />}
          <h3>{review.title}</h3>
          <p>{review.summary}</p>
          <small>
            {review.category} · {review.tags.map((t) => '#' + t).join('  ')}
          </small>
          <p>
            {editId
              ? '将更新原文章，保留原有发布状态、评论和互动数据。'
              : demo
                ? '仅在当前页面模拟发布，刷新后清空。草稿会保留在本机。'
                : '发布后所有访客均可阅读，当前本地草稿将移除。'}
          </p>
          <div className="writeReviewActions">
            <Button
              type="text"
              rootClassName="uiAction"
              disabled={sending}
              onClick={() => setReview(undefined)}
            >
              继续编辑
            </Button>
            <Button
              type="text"
              rootClassName="uiAction"
              className="writePrimary"
              disabled={sending}
              onClick={publish}
            >
              {sending ? '保存中…' : editId ? '确认更新' : demo ? '确认模拟发布' : '确认发布'}
            </Button>
          </div>
        </Panel>
      )}
    </div>
  )
}
