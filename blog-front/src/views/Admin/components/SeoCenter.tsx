import { Modal, Button, Collapse, Form, Input, Progress, Typography } from 'antd'
import { useEffect, useState, useRef } from 'react'
import { ReloadOutlined, ExportOutlined } from '@ant-design/icons'
import {
  documents,
  getSeo,
  saveSeo,
  inspectSite,
  scanBatch,
  type SeoStats,
  type SeoPost,
  type LinkCheck,
  type SeoSettings,
} from '../../../api/seo'
import { message } from '../../../components/Message/MessageProvider'
import './seo.css'

const demo = import.meta.env.DEV && import.meta.env.MODE === 'demo'
const tabs = ['收录概览', '站点设置', '文章检查'] as const
export default function SeoCenter({ onWrite }: { onWrite: (id: string) => void }) {
  const [data, setData] = useState<SeoStats>()
  const [tab, setTab] = useState<(typeof tabs)[number]>(tabs[0])
  const [days, setDays] = useState(30)
  const [retry, setRetry] = useState(0)
  const [error, setError] = useState(false)
  const [checks, setChecks] = useState<string[]>([])
  const [revision, refresh] = useState(0)
  const origin = data?.settings.origin
  useEffect(() => {
    const ctrl = new AbortController()
    getSeo(days, ctrl.signal)
      .then((value) => {
        if (!ctrl.signal.aborted) setData(value)
      })
      .catch(() => {
        if (!ctrl.signal.aborted) setError(true)
      })
    return () => ctrl.abort()
  }, [days, retry])
  useEffect(() => {
    if (!origin || demo) return
    const ctrl = new AbortController()
    inspectSite(origin, ctrl.signal).then((result) => {
      if (!ctrl.signal.aborted) setChecks(result)
    })
    return () => ctrl.abort()
  }, [origin, revision])
  function recheck() {
    setChecks([])
    refresh((v) => v + 1)
  }
  const [draft, setDraft] = useState<SeoSettings>()
  return (
    <div className="desk seoCenter">
      <header className="deskHeading">
        <div>
          <h2>SEO 管理中心</h2>
          <p>
            {demo ? '演示数据 · ' : ''}
            {origin || '站点与搜索来源'}
          </p>
        </div>
      </header>
      <nav aria-label="SEO 管理">
        {tabs.map((t) => (
          <Button
            type="text"
            rootClassName="uiAction"
            key={t}
            aria-pressed={t === tab}
            onClick={() => setTab(t)}
          >
            {t}
          </Button>
        ))}
      </nav>
      {error ? (
        <div className="deskEmpty">
          加载失败{' '}
          <Button
            type="text"
            rootClassName="uiAction"
            onClick={() => {
              setError(false)
              setRetry(retry + 1)
            }}
          >
            重试
          </Button>
        </div>
      ) : !data ? (
        <p role="status">读取站点信息中…</p>
      ) : (
        <>
          {tab === tabs[0] && (
            <>
              <section className="deskPanel">
                <header>
                  <h3>公开文件</h3>
                  <Button
                    type="text"
                    rootClassName="uiAction"
                    disabled={demo || !checks.length}
                    onClick={recheck}
                  >
                    <ReloadOutlined spin={!demo && !checks.length} />
                    重新检测
                  </Button>
                </header>
                <small>通过当前访问地址检查文件类型、内容和域名。检测通过不代表已经收录。</small>
                <div className="seoFiles">
                  {documents.map((path, i) => (
                    <Typography.Link href={path} target="_blank" rel="noopener" key={path}>
                      <strong>
                        {['站点地图', 'RSS 订阅', '爬虫规则'][i]} <ExportOutlined />
                      </strong>
                      <small>{path}</small>
                      <span aria-live="polite">
                        {demo ? '演示站未检测' : checks[i] || '检测中…'}
                      </span>
                    </Typography.Link>
                  ))}
                </div>
              </section>
              <section className="deskPanel">
                <header>
                  <h3>搜索流量</h3>
                  <div>
                    {[7, 30].map((n) => (
                      <Button
                        type="text"
                        rootClassName="uiAction"
                        key={n}
                        aria-pressed={days === n}
                        onClick={() => {
                          if (n !== days) {
                            setData(undefined)
                            setDays(n)
                          }
                        }}
                      >
                        近 {n} 天
                      </Button>
                    ))}
                  </div>
                </header>
                <small>
                  按 UTC 日统计成功请求，含今天。仅记录启用后的数据，来源缺失的访问不计入搜索来访。
                </small>
                <div className="seoColumns">
                  {(['search', 'bot'] as const).map((kind) => {
                    const rows = data.counts.filter((r) => r.kind === kind)
                    const total = rows.reduce((sum, r) => sum + r.hits, 0)
                    return (
                      <section key={kind}>
                        <h4>
                          {kind === 'search'
                            ? '搜索来访 · 按来源网址'
                            : '爬虫访问 · 按 User-Agent 估算'}
                          · {total} 次
                        </h4>
                        {!rows.length && <small>这段时间暂无记录</small>}
                        {rows.map((r) => (
                          <div className="seoBar" key={r.engine}>
                            <span>{r.engine}</span>
                            <Progress
                              showInfo={false}
                              size="small"
                              strokeColor="var(--accent)"
                              percent={total ? (100 * r.hits) / total : 0}
                            />
                            <b>{r.hits}</b>
                          </div>
                        ))}
                      </section>
                    )
                  })}
                </div>
              </section>
              <section className="deskPanel">
                <header>
                  <h3>公开文章</h3>
                  <Button type="text" rootClassName="uiAction" onClick={() => setTab(tabs[2])}>
                    检查文章 →
                  </Button>
                </header>
                <p>
                  共 {data.posts.length} 篇，{data.posts.filter((p) => p.issues.length > 0).length}{' '}
                  篇有改进建议。
                </p>
              </section>
            </>
          )}
          {tab === tabs[1] && (
            <Settings
              value={draft || data.settings}
              change={setDraft}
              saved={(settings) => {
                setData({ ...data, settings })
                setDraft(undefined)
                recheck()
              }}
              original={data.settings}
            />
          )}
          {tab === tabs[2] && <Audit posts={data.posts} onWrite={onWrite} />}
        </>
      )}
    </div>
  )
}

function Settings({
  value,
  change,
  saved,
  original,
}: {
  value: SeoSettings
  change: (s: SeoSettings) => void
  saved: (s: SeoSettings) => void
  original: SeoSettings
}) {
  const [busy, setBusy] = useState(false)
  const [modal, context] = Modal.useModal()
  function field(key: keyof SeoSettings, title: string, maxLength = 256) {
    const props = {
      maxLength,
      value: value[key],
      required: ['title', 'description', 'origin'].includes(key),
      onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
        change({ ...value, [key]: e.target.value }),
    }
    return (
      <label>
        {title}
        {key === 'description' ? (
          <Input.TextArea variant="borderless" rows={3} {...props} />
        ) : (
          <Input
            variant="borderless"
            {...props}
            type={key === 'origin' || key === 'previous' ? 'url' : 'text'}
          />
        )}
      </label>
    )
  }
  return (
    <Form
      onFinish={async () => {
        if (
          (value.origin !== original.origin || value.previous !== original.previous) &&
          !(await modal.confirm({
            title: '确认更新域名',
            content:
              '将更新公开链接与旧域名跳转。请确认新域名已经可以访问，且旧域名已转发至此服务。',
          }))
        )
          return
        setBusy(true)
        try {
          saved(await saveSeo(value))
          message.success('站点设置已保存')
        } catch {
          /* request interceptor shows the API error */
        } finally {
          setBusy(false)
        }
      }}
    >
      {context}
      <fieldset disabled={busy} className="deskPanel">
        <h3>搜索展示</h3>
        {field('title', '网站标题', 100)}
        {field('description', '网站描述', 500)}
        {field('keywords', '关键词（用逗号分隔）', 300)}
        <div className="seoPreview">
          <small>首页预览 · 实际摘要由搜索引擎决定</small>
          <strong>{value.title}</strong>
          <small>{value.origin}</small>
          <p>{value.description}</p>
        </div>
      </fieldset>
      <fieldset disabled={busy} className="deskPanel">
        <h3>站点验证</h3>
        <small>
          只填平台提供的 meta 标签中 content 的值。保存后回到对应平台验证所有权并提交 /sitemap.xml。
        </small>
        {field('google', 'Google · google-site-verification')}
        {field('bing', 'Bing · msvalidate.01')}
        {field('baidu', '百度 · baidu-site-verification')}
      </fieldset>
      <fieldset disabled={busy} className="deskPanel">
        <h3>域名与迁移</h3>
        {field('origin', '公开地址（含 https://，不含路径）', 255)}
        <small>保存后优先于服务器环境变量，用于文章规范链接、分享、RSS 和站点地图。</small>
        {field('previous', '旧站地址（选填，清空即停用跳转）', 255)}
        <small>
          旧站首页、文章与订阅文件将 301 跳转到新站并保留查询参数。需先配置
          DNS、证书与反向代理，保留原始 Host。
        </small>
        {value.previous && (
          <p>
            {value.previous}/rss.xml → {value.origin}/rss.xml
          </p>
        )}
      </fieldset>
      <footer>
        <Button
          type="text"
          rootClassName="uiAction"
          disabled={busy}
          onClick={() => change(original)}
        >
          撤销修改
        </Button>
        <Button
          type="text"
          rootClassName="uiAction"
          htmlType="submit"
          className="deskPrimary"
          disabled={busy}
        >
          {busy ? '保存中…' : '保存设置'}
        </Button>
      </footer>
    </Form>
  )
}

type Report = { post: SeoPost; results: LinkCheck[]; error?: boolean }
function Audit({ posts, onWrite }: { posts: SeoPost[]; onWrite: (id: string) => void }) {
  const [busy, setBusy] = useState(false)
  const [reports, setReports] = useState<Report[]>([])
  const [query, setQuery] = useState('')
  const [only, setOnly] = useState(false)
  const ctrl = useRef<AbortController | null>(null)
  useEffect(() => () => ctrl.current?.abort(), [])
  const list = posts.filter(
    (p) => p.title.toLowerCase().includes(query.trim().toLowerCase()) && (!only || p.issues.length),
  )
  async function start(selected: SeoPost[]) {
    const current = new AbortController()
    ctrl.current = current
    setBusy(true)
    setReports([])
    for (const post of selected) {
      const results: LinkCheck[] = []
      let error = false
      try {
        for (;;) {
          const batch = await scanBatch(post.id, results.length, current.signal)
          results.push(...batch.results)
          if (!batch.results.length || results.length >= batch.total) break
        }
      } catch {
        error = true
      }
      if (current.signal.aborted) break
      setReports((prev) => [...prev, { post, results, error }])
    }
    setBusy(false)
  }
  return (
    <section className="deskPanel">
      <header>
        <h3>文章检查 · {list.length} 篇</h3>
        {busy ? (
          <Button type="text" rootClassName="uiAction" onClick={() => ctrl.current?.abort()}>
            停止检测
          </Button>
        ) : (
          <Button
            type="text"
            rootClassName="uiAction"
            disabled={!list.length || demo}
            onClick={() => start(list)}
          >
            检测所列文章的链接
          </Button>
        )}
      </header>
      <small>
        建议依据标题、摘要、分类和封面生成。手动检测封面和 Markdown 链接，向公网目标发送 HEAD
        请求。404、410 视为失效，超时或拒绝访问需人工确认。
      </small>
      <div className="seoFilter">
        <Input
          variant="borderless"
          aria-label="搜索标题"
          placeholder="搜索文章标题"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <Button
          type="text"
          rootClassName="uiAction"
          aria-pressed={only}
          onClick={() => setOnly(!only)}
        >
          仅看有建议
        </Button>
      </div>
      {(busy || reports.length > 0) && (
        <div className="seoPreview" role="status">
          <strong>
            {busy ? '检测中' : '已检测'} · {reports.length} 篇 ·{' '}
            {reports.reduce((n, r) => n + r.results.length, 0)} 个链接
          </strong>
          {reports.map((r) => (
            <Collapse
              ghost
              key={r.post.id}
              items={[
                {
                  key: 'content',
                  label: (
                    <>
                      {r.post.title}·{' '}
                      {r.error
                        ? '检测失败'
                        : r.results.length +
                          ' 个链接，' +
                          r.results.filter((l) => l.status === 'broken').length +
                          ' 个失效，' +
                          r.results.filter((l) => l.status === 'unknown').length +
                          ' 个待确认'}
                    </>
                  ),
                  children: (
                    <>
                      {r.results.map((l) => (
                        <p key={l.url}>
                          {l.status === 'broken' ? '失效' : l.status === 'ok' ? '正常' : '待确认'} ·{' '}
                          {l.detail} · {l.url}
                        </p>
                      ))}
                    </>
                  ),
                },
              ]}
            />
          ))}
        </div>
      )}
      {!list.length && <p className="deskEmpty">暂无匹配的公开文章</p>}
      {list.map((p) => (
        <div key={p.id} className="seoPost">
          <div>
            <b>{p.title}</b>
            <small>{p.issues.join(' · ') || '信息完整'}</small>
          </div>
          <Button
            type="text"
            rootClassName="uiAction"
            disabled={busy || demo}
            onClick={() => start([p])}
          >
            查链接
          </Button>
          <Button type="text" rootClassName="uiAction" onClick={() => onWrite(p.id)}>
            编辑
          </Button>
        </div>
      ))}
    </section>
  )
}
