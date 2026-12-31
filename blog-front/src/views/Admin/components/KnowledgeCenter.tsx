import { Button, Checkbox, Form, Input, Select } from 'antd'
import { useState } from 'react'
import { PlusOutlined, SyncOutlined, SearchOutlined } from '@ant-design/icons'
import { message } from '../../../components/Message/MessageProvider'
import {
  loadKnowledge,
  saveDocument,
  deleteDocument,
  syncKnowledge,
  saveRetrieval,
  previewDocument,
  testRetrieval,
  type KnowledgeDoc,
  type KnowledgeSettings,
  type Passage,
  type SearchResult,
} from '../../../api/knowledge'
import { DeskDialog, LoadingState } from './WorkspaceUI'
import { errorText, useResource } from './useResource'
import KnowledgeMemoryPanel from './KnowledgeMemoryPanel'
import './knowledge.css'

const kinds = { article: '博客文章', faq: '常见问答', markdown: 'Markdown' }
const fields = ['标题', '标签', '小节', '摘要', '分类', '正文']
const tabs = ['知识文档', '检索测试', '检索设置']
type Draft = KnowledgeDoc & { content: string }
type Modal =
  | { view: 'edit'; doc: Draft }
  | { view: 'preview'; doc: KnowledgeDoc; chunks: Passage[] }
  | { view: 'delete'; doc: KnowledgeDoc }
const empty: Draft = { id: '', title: '', kind: 'faq', enabled: false, count: 0, content: '' }
function RetrievalSettings({
  initial,
  fullBytes,
  onSave,
  busy,
}: {
  initial: KnowledgeSettings
  fullBytes: number
  onSave: (s: KnowledgeSettings) => void
  busy: boolean
}) {
  const [s, set] = useState(initial)
  return (
    <Form
      className="kbForm"
      onFinish={() => {
        onSave(s)
      }}
    >
      <h3>索引缓存</h3>
      <label className="kbLimit">
        缓存容量上限（MiB）
        <Input
          variant="borderless"
          id="kb-cache-limit"
          type="number"
          min={0}
          max={4096}
          step={1}
          required
          aria-describedby="kb-limit-hint"
          value={Number.isNaN(s.cacheMiB) ? '' : s.cacheMiB}
          onChange={(e) => set({ ...s, cacheMiB: e.target.valueAsNumber })}
        />
      </label>
      <small id="kb-limit-hint">
        每个 Go 进程可设 0 至 4096 MiB，默认 64
        MiB。仅限分段和词频缓存，文档目录与临时内存另计。空间不足时优先保留最近引用的文档。当前全量缓存至少需要{' '}
        {Math.ceil(fullBytes / 1048576)} MiB。
      </small>
      {s.cacheMiB >= 0 && (s.cacheMiB === 0 || s.cacheMiB * 1048576 < fullBytes) && (
        <p className="kbNotice" role="status">
          {s.cacheMiB === 0 ? '关闭缓存后，所有资料' : '超过容量的资料'}
          将从数据库按需读取，仍可检索，响应可能变慢。
        </p>
      )}
      <h3>全文检索 · BM25</h3>
      <small>按标题和段落切分正文。修改长度后将重新分段，调高字段权重可优先匹配该字段。</small>
      <div className="kbFields">
        <label>
          每段字数上限
          <Input
            variant="borderless"
            required
            type="number"
            min="200"
            max="1500"
            value={s.size || ''}
            onChange={(e) => set({ ...s, size: +e.target.value })}
          />
        </label>
        <label>
          最多引用片段
          <Input
            variant="borderless"
            required
            type="number"
            min="1"
            max="10"
            value={s.limit || ''}
            onChange={(e) => set({ ...s, limit: +e.target.value })}
          />
        </label>
      </div>
      <div className="kbFields">
        {fields.map((field, i) => (
          <label key={field}>
            {field}权重
            <Input
              variant="borderless"
              required
              type="number"
              min="0"
              max="10"
              step="0.1"
              value={Number.isNaN(s.weights[i]) ? '' : s.weights[i]}
              onChange={(e) =>
                set({
                  ...s,
                  weights: s.weights.map((v, j) => (i === j ? e.target.valueAsNumber : v)),
                })
              }
            />
          </label>
        ))}
      </div>
      <label>
        同义词 · 每行一组，用逗号分隔
        <Input.TextArea
          variant="borderless"
          rows={6}
          maxLength={4000}
          value={s.synonyms}
          onChange={(e) => set({ ...s, synonyms: e.target.value })}
        />
      </label>
      <Checkbox
        className="kbCheck"
        checked={s.rewrite}
        onChange={(e) => set({ ...s, rewrite: e.target.checked })}
      >
        未命中时用对话模型改写问题
      </Checkbox>
      <small>仅在已启用对话模型时生效。会额外发送一次问题，最多等待 5 秒。</small>
      <div>
        <Button
          type="text"
          rootClassName="uiAction"
          htmlType="submit"
          className="deskPrimary"
          disabled={busy || !s.weights.some(Boolean)}
        >
          保存检索设置
        </Button>
      </div>
    </Form>
  )
}
function RetrievalTest() {
  const [q, setQ] = useState('')
  const [result, setResult] = useState<SearchResult>()
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  return (
    <div className="kbForm">
      <h3>测试站内检索</h3>
      <small>
        查看发送给助手的候选片段，不生成回答，不计入问答统计。开启问题改写后，未命中时会调用对话模型。
      </small>
      <Form
        className="kbBar"
        onFinish={async () => {
          setPending(true)
          setResult(undefined)
          setError('')
          try {
            setResult(await testRetrieval(q.trim()))
          } catch (e) {
            setError(errorText(e))
          } finally {
            setPending(false)
          }
        }}
      >
        <Input
          variant="borderless"
          disabled={pending}
          aria-label="测试问题"
          placeholder="输入访客可能提出的问题"
          value={q}
          maxLength={500}
          onChange={(e) => setQ(e.target.value)}
        />
        <Button
          type="text"
          rootClassName="uiAction"
          htmlType="submit"
          className="deskPrimary"
          disabled={pending || !q.trim()}
        >
          <SearchOutlined />
          {pending ? '检索中…' : '开始检索'}
        </Button>
      </Form>
      {error && <p role="alert">{error}</p>}
      {result && (
        <div aria-live="polite">
          <p>
            {result.references.length
              ? '命中 ' + result.references.length + ' 个片段'
              : '未命中，请尝试调整关键词或同义词'}{' '}
            · {result.ms} ms
          </p>
          {result.rewrite && <p>改写关键词 · {result.rewrite}</p>}
          {result.references.map((v, i) => (
            <div key={i} className="kbExcerpt">
              <strong>
                {i + 1}. {v.title}
              </strong>
              <small>
                {kinds[v.kind]} · 第 {v.line} 行 · 得分 {v.score}
                {v.heading && ' · ' + v.heading}
              </small>
              <div>{v.text}</div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
export default function KnowledgeCenter() {
  const { data, error, loading, refresh } = useResource(loadKnowledge)
  const [tab, setTab] = useState(0)
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState('')
  const [modal, setModal] = useState<Modal>()
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState('')
  const [page, setPage] = useState(1)
  const close = () => {
    if (!busy) {
      setModal(undefined)
      setProblem('')
    }
  }
  async function run(task: () => Promise<unknown>, success?: string) {
    if (busy) return
    setBusy(true)
    setProblem('')
    try {
      await task()
      if (success) {
        setModal(undefined)
        message.success(success)
        refresh()
      }
    } catch (e) {
      setProblem(errorText(e))
    } finally {
      setBusy(false)
    }
  }
  if (!data || error)
    return (
      <div className="desk">
        <LoadingState error={error} retry={refresh} />
      </div>
    )
  const enabled = data.documents.filter((v) => v.enabled).length
  const filtered = data.documents.filter(
    (v) =>
      (filter === 'disabled' ? !v.enabled : !filter || v.kind === filter) &&
      v.title.toLowerCase().includes(query.trim().toLowerCase()),
  )
  const pages = Math.max(1, Math.ceil(filtered.length / 12))
  const current = Math.min(page, pages)
  const edit = modal?.view === 'edit' ? modal.doc : undefined
  const patch = (change: Partial<Draft>) => {
    if (edit) setModal({ view: 'edit', doc: { ...edit, ...change } })
  }
  const locked = busy || loading
  return (
    <div className="desk kb">
      <header className="deskHeading">
        <div>
          <h2>AI 知识库</h2>
          <p>自动同步已发布文章 · 最近同步 {new Date(data.synced).toLocaleString()}</p>
        </div>
        <div>
          <Button
            type="text"
            rootClassName="uiAction"
            disabled={locked}
            onClick={() => run(() => syncKnowledge(false), '同步完成')}
          >
            <SyncOutlined spin={locked} />
            {data.failed ? '重试同步' : '同步'}
          </Button>
          <Button
            type="text"
            rootClassName="uiAction"
            disabled={locked}
            onClick={() => run(() => syncKnowledge(true), '已重建全部索引')}
          >
            重建索引
          </Button>
          <Button
            type="text"
            rootClassName="uiAction"
            className="deskPrimary"
            disabled={locked}
            onClick={() => {
              setProblem('')
              setModal({ view: 'edit', doc: empty })
            }}
          >
            <PlusOutlined />
            新增资料
          </Button>
        </div>
      </header>
      {data.failed && <p role="alert">上次同步失败，当前显示上次成功的索引。请重试同步。</p>}
      {problem && !modal && <p role="alert">{problem}</p>}
      <div className="deskPanel kbStats">
        {['已收录文档', '索引片段', '近 7 天提问', '近 7 天命中率'].map((label, i) => (
          <div key={label}>
            <small>{label}</small>
            <strong>
              {
                [
                  enabled,
                  data.chunks,
                  data.queries,
                  data.queries ? ((data.hits / data.queries) * 100).toFixed(1) + '%' : '—',
                ][i]
              }
            </strong>
          </div>
        ))}
      </div>
      <KnowledgeMemoryPanel
        key={data.synced}
        initial={data.memory}
        adjust={() => {
          setTab(2)
          requestAnimationFrame(() => {
            const input = document.getElementById('kb-cache-limit')
            input?.focus({ preventScroll: true })
            input?.scrollIntoView({ block: 'center' })
          })
        }}
      />
      <div className="deskPanel">
        <nav aria-label="知识库功能">
          {tabs.map((v, i) => (
            <Button
              type="text"
              rootClassName="uiAction"
              key={v}
              aria-pressed={tab === i}
              onClick={() => {
                setTab(i)
                setProblem('')
              }}
            >
              {v}
            </Button>
          ))}
        </nav>
        {tab === 2 ? (
          <RetrievalSettings
            initial={data.settings}
            fullBytes={data.memory.fullBytes}
            onSave={(s) => run(() => saveRetrieval(s), '检索设置已更新')}
            busy={locked}
          />
        ) : tab === 1 ? (
          <RetrievalTest />
        ) : (
          <>
            <div className="kbBar">
              <Input
                variant="borderless"
                type="search"
                placeholder="搜索标题或问题"
                aria-label="搜索标题或问题"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value)
                  setPage(1)
                }}
              />
              <Select
                className="uiSelect"
                aria-label="筛选知识文档"
                value={filter}
                onChange={(value: string) => {
                  setFilter(value)
                  setPage(1)
                }}
                options={[
                  { value: '', label: '全部资料' },
                  { value: 'disabled', label: '未收录' },
                  ...Object.entries(kinds).map(([value, label]) => ({ value, label })),
                ]}
              />
            </div>
            {!filtered.length && (
              <p className="deskEmpty">
                {data.documents.length
                  ? '没有符合条件的资料'
                  : '发布文章或新增资料后，会在这里显示。'}
              </p>
            )}
            {filtered.slice((current - 1) * 12, current * 12).map((doc) => (
              <div className="kbRow" key={doc.id}>
                <div>
                  <strong>{doc.title}</strong>
                  <small>
                    {kinds[doc.kind]} · {doc.enabled ? doc.count + ' 个片段' : '未收录'}
                  </small>
                </div>
                <div>
                  <Button
                    type="text"
                    rootClassName="uiAction"
                    disabled={locked}
                    onClick={() =>
                      run(async () => {
                        const { chunks } = await previewDocument(doc.id)
                        setModal({ view: 'preview', doc, chunks })
                      })
                    }
                  >
                    预览
                  </Button>
                  {doc.kind === 'article' ? (
                    <Button
                      type="text"
                      rootClassName="uiAction"
                      disabled={locked}
                      onClick={() =>
                        run(
                          () => saveDocument({ id: doc.id, kind: doc.kind, enabled: !doc.enabled }),
                          doc.enabled ? '已从问答中排除' : '已收录文章',
                        )
                      }
                    >
                      {doc.enabled ? '排除' : '收录'}
                    </Button>
                  ) : (
                    <>
                      <Button
                        type="text"
                        rootClassName="uiAction"
                        disabled={locked}
                        onClick={() =>
                          run(async () => {
                            const { content } = await previewDocument(doc.id)
                            setModal({ view: 'edit', doc: { ...doc, content } })
                          })
                        }
                      >
                        编辑
                      </Button>
                      <Button
                        type="text"
                        rootClassName="uiAction"
                        disabled={locked}
                        onClick={() => setModal({ view: 'delete', doc })}
                      >
                        删除
                      </Button>
                    </>
                  )}
                </div>
              </div>
            ))}
            <footer>
              <small>共 {filtered.length} 份资料</small>
              <div>
                <Button
                  type="text"
                  rootClassName="uiAction"
                  disabled={current === 1}
                  onClick={() => setPage(current - 1)}
                >
                  上一页
                </Button>{' '}
                {current} / {pages}{' '}
                <Button
                  type="text"
                  rootClassName="uiAction"
                  disabled={current === pages}
                  onClick={() => setPage(current + 1)}
                >
                  下一页
                </Button>
              </div>
            </footer>
          </>
        )}
      </div>
      {modal && (
        <DeskDialog
          title={
            edit
              ? edit.id
                ? '编辑资料'
                : '新增资料'
              : modal.view === 'preview'
                ? '分段预览'
                : '删除资料'
          }
          close={close}
        >
          {edit && (
            <Form
              className="kbForm"
              onFinish={() => {
                void run(
                  () => saveDocument(edit),
                  edit.enabled ? '已保存并收录资料' : '已保存，暂不用于问答',
                )
              }}
            >
              <label>
                资料类型
                <Select
                  className="uiSelect"
                  aria-label="资料类型"
                  value={edit.kind}
                  onChange={(value: string) =>
                    patch({ kind: value === 'faq' ? 'faq' : 'markdown' })
                  }
                  options={[
                    { value: 'faq', label: '常见问答' },
                    { value: 'markdown', label: 'Markdown' },
                  ]}
                />
              </label>
              <label>
                {edit.kind === 'faq' ? '问题' : '标题'}
                <Input
                  variant="borderless"
                  required
                  value={edit.title}
                  maxLength={200}
                  onChange={(e) => patch({ title: e.target.value })}
                />
              </label>
              <label>
                {edit.kind === 'faq' ? '答案' : 'Markdown 正文'}
                <Input.TextArea
                  variant="borderless"
                  required
                  rows={9}
                  value={edit.content}
                  onChange={(e) => patch({ content: e.target.value })}
                />
              </label>
              <Checkbox
                className="kbCheck"
                checked={edit.enabled}
                onChange={(e) => patch({ enabled: e.target.checked })}
              >
                收录到公开问答
              </Checkbox>
              <small>
                收录后访客可以看到原文片段，内容也可能发送至配置的对话模型。请勿填写私密信息。
              </small>
              <footer>
                <Button type="text" rootClassName="uiAction" onClick={close}>
                  取消
                </Button>
                <Button
                  type="text"
                  rootClassName="uiAction"
                  htmlType="submit"
                  className="deskPrimary"
                  disabled={busy || !edit.title.trim() || !edit.content.trim()}
                >
                  保存资料
                </Button>
              </footer>
            </Form>
          )}
          {modal.view === 'preview' && (
            <>
              <p>
                {modal.doc.title} · {modal.chunks.length} 个片段{!modal.doc.enabled && '（未收录）'}
              </p>
              {modal.chunks.map((v, i) => (
                <div key={i} className="kbExcerpt">
                  <small>
                    第 {v.line} 行 · {v.heading}
                  </small>
                  <div>{v.text}</div>
                </div>
              ))}
            </>
          )}
          {modal.view === 'delete' && (
            <>
              <p>确定删除「{modal.doc.title}」？此操作无法撤销。</p>
              <footer>
                <Button type="text" rootClassName="uiAction" onClick={close}>
                  取消
                </Button>
                <Button
                  type="text"
                  rootClassName="uiAction"
                  className="deskPrimary"
                  disabled={busy}
                  onClick={() => run(() => deleteDocument(modal.doc.id), '资料已删除')}
                >
                  确认删除
                </Button>
              </footer>
            </>
          )}
          {problem && <p role="alert">{problem}</p>}
        </DeskDialog>
      )}
    </div>
  )
}
