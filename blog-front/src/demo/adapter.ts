import { detachDemoMarks, demoShelf, demoArticle, demoFavorite } from './reading'
import type { AxiosAdapter } from 'axios'
import type { KnowledgeDoc, KnowledgeSettings } from '../api/knowledge'
type DemoDoc = KnowledgeDoc & {
  content: string
  publishDate?: string
  category?: string
  cover?: string
}
const documents = new Map<string, DemoDoc>()
const excluded = new Set<string>()
let settingsKB: KnowledgeSettings = {
  cacheMiB: 64,
  size: 650,
  limit: 6,
  weights: [5, 4, 3.5, 3, 2.5, 1],
  rewrite: false,
  synonyms: 'Go,Golang\nAI,人工智能',
}
const demoDocs = (): DemoDoc[] => [
  ...published().map((a) => ({
    id: a.id,
    kind: 'article' as const,
    title: a.title,
    content: a.content,
    publishDate: a.publishDate.length === 10 ? a.publishDate + 'T09:30:00+08:00' : a.publishDate,
    category: a.category,
    cover: a.cover || undefined,
    enabled: !excluded.has(a.id),
    count: excluded.has(a.id) ? 0 : 1,
  })),
  ...documents.values(),
]
const demoSearch = (q: string, sources: string[] = [], skip: string[] = []) =>
  demoDocs()
    .sort((a, b) => (b.publishDate ?? '').localeCompare(a.publishDate ?? ''))
    .filter(
      (d) =>
        d.enabled &&
        !skip.includes(d.id) &&
        (/最新|最近|换一篇|推荐/.test(q)
          ? d.kind === 'article' && !sources.includes(d.id)
          : sources.length
            ? sources.includes(d.id)
            : [d.title, d.content].join(' ').toLowerCase().includes(q.toLowerCase())),
    )
    .slice(0, Math.min(settingsKB.limit, /一篇/.test(q) ? 1 : /最新|最近|推荐/.test(q) ? 3 : 10))
    .map((d) => ({
      id: d.id,
      title: d.title,
      kind: d.kind,
      publishDate: d.publishDate,
      category: d.category,
      cover: d.cover,
      text: d.content.slice(0, settingsKB.size),
      line: 1,
      heading: '',
      score: 1,
    }))
import type { ArticleDetail, Comment, CreateArticleRequest } from '../types/api'
import type { Notice } from '../api/notifications'
import { articles, categories, comments, host, letters, tags, visitor } from './fixtures'

import type { Holiday } from '../api/island'
const demoHolidays: Holiday[] = []
import type { Asset } from '../api/workspace'
import type { ManagedUser } from '../api/adminUsers'
const demoUsers: ManagedUser[] = [host, visitor].map((u, i) => ({
  id: u.id,
  name: u.name,
  email: i ? 'visitor@example.test' : 'admin@example.test',
  bio: u.bio ?? '',
  role: i ? 'user' : 'admin',
  status: 'active',
  protected: !i,
  createdAt: '2026-12-01T08:00:00Z',
  updatedAt: '2026-12-01T08:00:00Z',
}))
const assets: Asset[] = []
const imageUses = (url: string) =>
  articles.filter((a) => a.cover?.includes(url) || a.content.includes(url)).length
const demoTrend = [
  102, 133, 94, 144, 128, 161, 180, 132, 117, 142, 155, 130, 146, 187, 156, 175, 129, 188, 227, 192,
  138, 184, 153, 128, 206, 173, 268, 217, 316, 284,
].map((views, index) => ({
  day: new Date(Date.now() + 8 * 3600000 - (29 - index) * 86400000).toISOString().slice(0, 10),
  views,
}))
const registry = {
  categories: categories.map(({ name }, i) => ({ id: 'group-' + i, name })),
  tags: tags.map(({ name }, i) => ({ id: 'tag-' + i, name })),
}
type Kind = keyof typeof registry
const hasName = (article: ArticleDetail, kind: Kind, name: string) =>
  kind === 'tags' ? article.tags.includes(name) : article.category === name
function changeName(kind: Kind, old: string, name: string) {
  for (const article of articles) {
    if (!hasName(article, kind, old)) continue
    if (kind === 'categories') article.category = name
    else article.tags = [...new Set(article.tags.map((tag) => (tag === old ? name : tag)))]
  }
}
let ai = { contextTokens: 0, url: '', model: '', enabled: false, hasKey: false, fromEnv: false }
const defaultPersonas = {
  classic: {
    role: '喜欢翻阅手帐的博客阅读助手',
    prompt:
      '用简洁自然的中文回答，语气像和朋友一起翻阅手帐。推荐文章时，先说明它与读者兴趣的联系，再介绍一处值得细读的内容。优先控制在 200 字以内。',
  },
  island: {
    role: '熟悉岛上各个站点的旅行向导',
    prompt:
      '用轻松、亲切的中文陪访客探索小岛。先回答问题，再根据访客的兴趣推荐下一站，简单说明那里有什么。优先控制在 200 字以内。',
  },
}
const personas = { ...defaultPersonas }
const seo = {
  title: '星夜随笔',
  description: '记录海岛、生活和技术。',
  keywords: '随笔,技术',
  origin: 'https://starlitnotes.duckdns.org',
  previous: '',
  google: '',
  bing: '',
  baidu: '',
}
const site = { enableGuestbook: true, enableSocials: true, enableUserEdit: false }
const ipdb = {
  plan: { enabled: false, weekly: false, hour: 3 },
  versions: ['country.mmdb', 'GeoLite2-ASN.mmdb', 'ip2region_v4.xdb', 'ip2region_v6.xdb'].map(
    (name, i) => ({ name, digest: 'demo000' + i, built: '2026-12-2' + i + 'T00:00:00Z' }),
  ),
  running: false,
  checked: '',
  updated: '',
  next: '',
  message: '',
  failed: false,
}
const pinnedFirst = (a: ArticleDetail, b: ArticleDetail) => Number(!!b.pinned) - Number(!!a.pinned)
const published = () => articles.filter((a) => !a.status || a.status === 'approved')
const groupList = (kind: Kind, all: boolean) => {
  const entries = all ? articles : published()
  return registry[kind]
    .map(({ id, name }) => ({
      id: all ? id : name,
      name,
      count: entries.filter((a) => hasName(a, kind, name)).length,
    }))
    .filter((item) => all || item.count)
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))
}
const groupFor = (kind: Kind, name: string) =>
  registry[kind].find((g) => g.name.toLowerCase() === name.toLowerCase())

const inboxDemo: Notice[] = Object.values(comments)
  .flat()
  .map((c, index) => {
    const article = articles.find((a) => comments[a.id]?.includes(c))!
    return {
      id: String(index + 1),
      kind: index === 1 ? 'comment_like' : 'comment',
      actor: c.user.name,
      avatar: c.user.avatar || '',
      articleId: article.id,
      title: article.title,
      cover: article.cover || '',
      commentId: c.id,
      parentId: '',
      content: c.content,
      quote: '',
      createdAt: c.createdAt,
      unread: index < 2,
    }
  })
// This adapter is loaded only by the Vite demo server. Even unsupported calls
// stay in the browser, and no account credentials are saved.
export const demoAdapter: AxiosAdapter = async (config) => {
  const { url = '', method = 'get', params = {} } = config
  const respond = (data: unknown, code = 200, message = 'ok') => ({
    data: structuredClone({ code, message, data }),
    status: 200,
    statusText: 'OK',
    headers: {},
    config,
  })
  const submit = () => JSON.parse(config.data)
  if (url.startsWith('/reading/')) {
    const data = demoShelf(url, method, config.data, params, published())
    return data ? respond(data) : respond(null, 409, '阅读状态已变化')
  }
  if (url === '/notifications/unread' || url === '/notifications/read') {
    if (url === '/notifications/read' && method === 'post') {
      const { id, all } = submit()
      for (const item of inboxDemo) if (all || item.id === id) item.unread = false
    }
    return respond(inboxDemo.filter((n) => n.unread).length)
  }
  if (url === '/notifications') {
    const items = inboxDemo.filter(
      (n) =>
        params.filter === 'all' ||
        !params.filter ||
        (params.filter === 'unread' && n.unread) ||
        (params.filter === 'comments' && n.kind === 'comment') ||
        (params.filter === 'likes' && n.kind === 'comment_like'),
    )
    return respond({ items: params.preview ? items.slice(0, 4) : items, more: items.length > 4 })
  }
  const entry = () => ({
    id: crypto.randomUUID?.() ?? String(Date.now()),
    createdAt: new Date().toLocaleDateString('zh-CN'),
    user: visitor,
  })
  if (url === '/island/environment')
    return respond({
      status: 'unavailable',
      message: '演示环境不请求真实 IP 与天气',
      weatherCode: 0,
      serverNow: new Date().toISOString(),
    })
  if (url === '/island/holidays')
    return respond(
      demoHolidays.filter(
        (h) =>
          h.enabled &&
          Date.now() >= Date.parse(h.startsAt) &&
          Date.now() < Date.parse(h.startsAt) + h.durationMinutes * 60000,
      ),
    )
  if (url === '/admin/holidays' && method === 'get') return respond(demoHolidays)
  if (url.startsWith('/admin/holidays') && (method === 'post' || method === 'put')) {
    const h = JSON.parse(config.data) as Holiday
    // Demo schedules use browser time; no external service is called.
    const local = new Date(h.startLocal)
    const format = new Intl.DateTimeFormat('en-CA', {
      timeZone: h.timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    })
    const parts = format.formatToParts(local)
    const part = (key: string) => parts.find((p) => p.type === key)!.value
    const represented = new Date(
      `${part('year')}-${part('month')}-${part('day')}T${part('hour')}:${part('minute')}`,
    )
    h.startsAt = new Date(local.getTime() + local.getTime() - represented.getTime()).toISOString()
    h.id ||= crypto.randomUUID()
    const index = demoHolidays.findIndex((item) => item.id === h.id)
    if (index < 0) demoHolidays.push(h)
    else demoHolidays[index] = h
    return respond(h)
  }
  if (url.startsWith('/admin/holidays/') && method === 'delete') {
    const index = demoHolidays.findIndex((h) => h.id === url.split('/').pop())
    if (index >= 0) demoHolidays.splice(index, 1)
    return respond(null)
  }

  if (url.startsWith('/admin/users/') && url.endsWith('/password') && method === 'put') {
    const id = decodeURIComponent(url.split('/').at(-2)!)
    const user = demoUsers.find((u) => u.id === id)
    if (!user) return respond(null, 404, '用户不存在')
    const { password, confirmPassword } = submit()
    if (
      typeof password !== 'string' ||
      Array.from(password).length < 8 ||
      new TextEncoder().encode(password).length > 72
    )
      return respond(null, 400, '密码至少 8 个字符且不能超过 72 字节')
    if (password !== confirmPassword) return respond(null, 400, '两次输入的密码不一致')
    user.updatedAt = new Date().toISOString()
    return respond(null, 200, '演示：密码修改成功，不保存密码')
  }
  if (url === '/admin/users' && method === 'get') {
    const keyword = String(params.keyword ?? '').toLowerCase()
    const rows = demoUsers.filter(
      (u) =>
        (!params.role || u.role === params.role) &&
        (!params.status || u.status === params.status) &&
        [u.name, u.email, u.id].some((s) => s.toLowerCase().includes(keyword)),
    )
    const start = (Number(params.page || 1) - 1) * Number(params.pageSize || 20)
    return respond({
      list: rows.slice(start, start + Number(params.pageSize || 20)),
      total: rows.length,
    })
  }
  if (
    (url === '/admin/users' && method === 'post') ||
    (url.startsWith('/admin/users/') && method === 'put')
  ) {
    const { name, email, bio, role, status, password } = submit()
    const current = demoUsers.find((u) => u.id === decodeURIComponent(url.split('/').pop()!))
    if (method === 'put' && !current) return respond(null, 404, '用户不存在')
    if (
      !name?.trim() ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
      !['user', 'admin'].includes(role) ||
      !['active', 'disabled'].includes(status)
    )
      return respond(null, 400, '请检查用户资料')
    if (
      method === 'post' &&
      (Array.from(password ?? '').length < 8 || new TextEncoder().encode(password).length > 72)
    )
      return respond(null, 400, '请检查密码长度')
    if (
      demoUsers.some(
        (u) =>
          u.id !== current?.id &&
          (u.email.toLowerCase() === email.trim().toLowerCase() ||
            u.name.toLowerCase() === name.trim().toLowerCase()),
      )
    )
      return respond(null, 409, '该邮箱或昵称已被使用')
    if (
      current?.protected &&
      (role !== current.role || status !== current.status || email !== current.email)
    )
      return respond(null, 400, '受保护账号不能修改邮箱、角色或状态')
    const fields = {
      name: name.trim(),
      email: email.trim().toLowerCase(),
      bio,
      role,
      status,
      updatedAt: new Date().toISOString(),
    }
    if (current) return respond(Object.assign(current, fields))
    const user = {
      ...fields,
      id: crypto.randomUUID(),
      protected: false,
      createdAt: new Date().toISOString(),
    }
    demoUsers.unshift(user)
    return respond(user)
  }
  if (url === '/admin/ai' && method === 'get') return respond(ai)
  if (url === '/admin/ai/personas' && method === 'get')
    return respond({ personas, defaults: defaultPersonas })
  if (url.startsWith('/admin/ai/personas/') && method === 'put') {
    const mode = url.split('/').pop()
    if (mode !== 'classic' && mode !== 'island') return respond(null, 400, '不支持的助手')
    const input = submit()
    const role = input.role.trim(),
      prompt = input.prompt.trim()
    if (!role || !prompt || Array.from(role).length > 120 || Array.from(prompt).length > 4000)
      return respond(null, 400, '请检查角色和提示词长度')
    personas[mode] = { role, prompt }
    return respond(personas[mode])
  }
  if (url.startsWith('/admin/ai')) {
    const { url: endpoint, model, apiKey, enabled, clearKey, contextTokens = 0 } = submit()
    if (!/^https?:\/\/[^\s/?#@]+(?:\/[^?#]*)?$/.test(endpoint))
      return respond(null, 400, '请填写有效的 API 地址')
    if (ai.hasKey && !apiKey && !clearKey && endpoint !== ai.url)
      return respond(null, 400, '地址已变更，请重新输入或清除密钥')
    if (url === '/admin/ai/models')
      return respond(['starlit-chat', 'starlit-light', 'starlit-reasoner'])
    if (!model) return respond(null, 400, '请填写模型')
    if (url === '/admin/ai/test') return respond({ latencyMs: 128, streaming: true })
    if (method === 'put') {
      ai = {
        url: endpoint,
        contextTokens,
        model,
        enabled,
        hasKey: !!apiKey || (ai.hasKey && !clearKey),
        fromEnv: false,
      }
      return respond(ai)
    }
  }
  if (url === '/admin/knowledge/memory' || url === '/admin/knowledge') {
    const count = demoDocs().filter((d) => d.enabled).length
    const limitBytes = settingsKB.cacheMiB * 1048576
    const perDoc = 412 * 1024
    const cachedDocs = Math.min(count, Math.floor(limitBytes / perDoc))
    const memory = {
      sampled: new Date().toISOString(),
      bodyReads: 0,
      cacheBytes: perDoc * cachedDocs,
      limitBytes,
      fullBytes: perDoc * count,
      directoryBytes: 1024 + 512 * count,
      cachedDocs,
      coldDocs: count - cachedDocs,
      heapBytes: 24 * 1048576,
      runtimeBytes: 35 * 1048576,
      rssBytes: 39 * 1048576,
    }
    if (url === '/admin/knowledge/memory') return respond(memory)
    const docs = demoDocs()
    return respond({
      documents: docs,
      chunks: docs.filter((d) => d.enabled).length,
      queries: 0,
      hits: 0,
      failed: false,
      synced: new Date().toISOString(),
      settings: settingsKB,
      memory,
    })
  }
  if (url === '/admin/knowledge/settings') {
    settingsKB = submit()
    return respond(true)
  }
  if (url === '/admin/knowledge/search')
    return respond({ references: demoSearch(submit().question), rewrite: '', ms: 1 })
  if (url === '/admin/knowledge/sync') return respond(true)
  if (url === '/admin/knowledge/documents') {
    const doc = submit()
    const id = doc.id || crypto.randomUUID()
    if (doc.kind === 'article') {
      if (doc.enabled) excluded.delete(id)
      else excluded.add(id)
    } else documents.set(id, { ...doc, id, count: doc.enabled ? 1 : 0 })
    return respond({ id })
  }
  if (url.startsWith('/admin/knowledge/documents/')) {
    const id = url.split('/').at(-1)!
    if (method === 'delete') return respond(documents.delete(id))
    const content = demoDocs().find((d) => d.id === id)?.content ?? ''
    return respond({ content, chunks: [{ heading: '', text: content, line: 1 }] })
  }
  if (url === '/assistant/chat') {
    const { island, sources, question, skip } = submit()
    const today = /^(请问)?今天是?(星期几|周几|几号|几月几日)[？?。]*$/.test(question)
    const references = today ? [] : demoSearch(question, sources, skip)
    const name = island ? '灯塔船长' : '纸仔'
    const text = today
      ? '今天是' + new Date().toLocaleDateString('zh-CN', { dateStyle: 'full' }) + '。'
      : references.length
        ? '[1] ' + references[0].title
        : '我是' + name + '。演示环境没有连接真实模型，启用模型后就能一起聊这个话题了。'
    const tokens = Array.from('【演示】' + text)
    let sendRefs = references.length > 0
    const encoder = new TextEncoder()
    const data = new ReadableStream({
      async pull(controller) {
        await new Promise((resolve) => setTimeout(resolve, 55))
        if (config.signal?.aborted) {
          controller.close()
          return
        }
        if (sendRefs) {
          sendRefs = false
          controller.enqueue(encoder.encode('data: ' + JSON.stringify({ references }) + '\n\n'))
          return
        }
        const part = tokens.splice(0, 2).join('')
        controller.enqueue(
          encoder.encode('data: ' + (part ? JSON.stringify({ text: part }) : '[DONE]') + '\n\n'),
        )
        if (!part) controller.close()
      },
    })
    return { ...respond(null), data }
  }
  if (url === '/admin/ipdb' || url === '/admin/ipdb/update') {
    if (method === 'put') {
      ipdb.plan = submit()
      const next = new Date()
      next.setUTCHours(ipdb.plan.hour - 8, 0, 0, 0)
      while (
        next.getTime() <= Date.now() ||
        (ipdb.plan.weekly && new Date(next.getTime() + 8 * 3600000).getUTCDay() !== 1)
      )
        next.setUTCDate(next.getUTCDate() + 1)
      ipdb.next = ipdb.plan.enabled ? next.toISOString() : ''
    }
    if (method === 'post') {
      ipdb.checked = ipdb.updated = new Date().toISOString()
      ipdb.message = '模拟更新成功'
    }
    return respond(ipdb)
  }
  if (url === '/site/settings' || url === '/admin/settings') {
    if (method === 'put') Object.assign(site, submit())
    return respond({ ...site, aiEnabled: ai.enabled })
  }

  if (url === '/admin/logs') return respond({ list: [], total: 0 })
  if (url === '/admin/seo') {
    if (method === 'put') return respond({ ...Object.assign(seo, submit()) })
    return respond({
      settings: { ...seo },
      counts: [
        { kind: 'search', engine: 'Google', hits: 36 },
        { kind: 'bot', engine: 'bingbot', hits: 13 },
      ],
      posts: published().map((a) => ({
        id: a.id,
        title: a.title,
        issues: a.cover ? [] : ['缺少分享封面'],
      })),
    })
  }
  if (url === '/admin/seo/links') return respond({ total: 0, results: [] })
  if (url === '/admin/dashboard') {
    const posts = published()
    const sum = (prop: 'likes' | 'views' | 'favorites' | 'comments') =>
      posts.reduce((n, a) => n + a[prop], 0)
    return respond({
      posts: posts.length,
      views: sum('views'),
      likes: sum('likes'),
      favorites: sum('favorites'),
      comments: sum('comments'),
      top: posts.sort((a, b) => b.views - a.views).slice(0, 5),
      categories: groupList('categories', false).filter((c) => c.count),
      trend: demoTrend,
      recent: posts
        .flatMap((a) =>
          (comments[a.id] || []).map((c) => ({
            id: a.id,
            title: a.title,
            text: c.content,
            author: c.user.name,
            createdAt: c.createdAt,
          })),
        )
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .slice(0, 3),
    })
  }
  if (url === '/admin/posts') {
    const { keyword = '', status, page = 1, pageSize = 10 } = params
    const list = articles.filter(
      (a) =>
        (!status || (a.status || 'approved') === status) &&
        [a.title, a.summary, a.content].some((v) =>
          v.toLowerCase().includes(keyword.trim().toLowerCase()),
        ),
    )
    list.sort(pinnedFirst)
    return respond({ list: list.slice((page - 1) * pageSize, page * pageSize), total: list.length })
  }
  if (url === '/admin/images' && method === 'get')
    return respond(assets.map((a) => ({ ...a, uses: imageUses(a.url) })))
  if (url === '/admin/images' && method === 'post') {
    const file = config.data.get('file') as File
    const img = await createImageBitmap(file)
    const asset = {
      id: entry().id,
      name: file.name,
      width: img.width,
      height: img.height,
      url: URL.createObjectURL(file),
      size: file.size,
      uses: 0,
      createdAt: new Date().toISOString(),
    }
    img.close()
    assets.unshift(asset)
    return respond(asset)
  }
  if (url.startsWith('/admin/images/') && method === 'delete') {
    const i = assets.findIndex((a) => a.id === url.split('/')[3])
    if (i < 0) return respond(null, 404, '图片不存在')
    if (imageUses(assets[i].url)) return respond(null, 409, '图片正在使用')
    URL.revokeObjectURL(assets[i].url)
    assets.splice(i, 1)
    return respond(null)
  }
  if (url.startsWith('/admin/articles/') && method !== 'put' && method !== 'post') {
    const index = articles.findIndex((a) => a.id === url.split('/')[3])
    if (index < 0) return respond(null, 404, '文章不存在')
    if (method === 'delete') {
      detachDemoMarks(articles[index].id)
      articles.splice(index, 1)
      return respond(null)
    }
    return respond(articles[index])
  }
  if (url === '/admin/articles')
    return respond(
      articles.map((a) => ({
        ...a,
        author: a.author.name,
        date: a.publishDate.slice(0, 10),
        status: a.status || 'approved',
      })),
    )
  if (url.startsWith('/admin/articles/') && method === 'post') {
    const article = articles.find((a) => a.id === url.split('/')[3])
    if (!article) return respond(null, 404, '文章不存在')
    if (url.endsWith('/pin')) {
      if (article.status && article.status !== 'approved')
        return respond(null, 400, '只能置顶已发布的文章')
      for (const post of articles) post.pinned = post.id === article.id
      return respond(null)
    }
    if (url.endsWith('/unpin')) {
      article.pinned = false
      return respond(null)
    }
    article.pinned = false
    article.status = url.endsWith('/unpublish')
      ? 'draft'
      : url.endsWith('/approve')
        ? 'approved'
        : 'rejected'
    return respond(null)
  }
  const [, scope, resource, itemId] = url.split('/')
  if (scope === 'admin' && (resource === 'categories' || resource === 'tags')) {
    const kind = resource
    const id = itemId
    if (method === 'get' && !id) return respond(groupList(kind, true))
    const label = kind === 'tags' ? '标签' : '分类'
    const groups = registry[kind]
    const group = groups.find((g) => g.id === id)
    if (method !== 'post' && !group) return respond(null, 404, label + '不存在，请刷新列表')
    if (method === 'delete' && group) {
      const target = groups.find((g) => g.id === params.moveTo)
      const affected = articles.some((a) => hasName(a, kind, group.name))
      if (target === group || (!target && (affected || params.moveTo)))
        return respond(null, 409, '请选择有效的接收' + label)
      if (target) changeName(kind, group.name, target.name)
      groups.splice(groups.indexOf(group), 1)
      if (host.stats) host.stats[kind] = groupList(kind, false).length
      return respond(null)
    }
    const name = String(submit().name ?? '').trim()
    if (!name || name.length > 255 || (kind === 'tags' && /[,，\r\n]/.test(name)))
      return respond(null, 400, '请输入有效的' + label + '名称')
    const duplicate = groupFor(kind, name)
    if (duplicate && duplicate !== group) return respond(null, 409, '该' + label + '已存在')
    if (method === 'post') {
      const next = { id: entry().id, name }
      groups.push(next)
      return respond({ ...next, count: 0 })
    }
    if (method === 'put' && group) {
      changeName(kind, group.name, name)
      group.name = name
      return respond(null)
    }
  }
  if (url === '/blogger/profile') return respond(host)
  if (url === '/meta/categories') return respond(groupList('categories', false))
  if (url === '/meta/tags') return respond(groupList('tags', false))
  if (
    (url === '/articles' && method === 'post') ||
    (url.startsWith('/admin/articles/') && method === 'put')
  ) {
    const input: CreateArticleRequest = submit()
    const register = (kind: Kind, name: string) => {
      const existing = groupFor(kind, name)
      if (existing) return existing.name
      registry[kind].push({ id: entry().id, name })
      return name
    }
    const names = input.tags.map((tag) => tag.trim()).filter(Boolean)
    if (!names.length || names.some((n) => n.length > 255 || /[,，\r\n]/.test(n)))
      return respond(null, 400, '请填写有效的标签')
    input.category = register('categories', input.category.trim())
    input.tags = [...new Set(names.map((name) => register('tags', name)))]
    if (method === 'put') {
      const existing = articles.find((a) => a.id === url.split('/')[3])
      if (!existing) return respond(null, 404, '文章不存在')
      return respond(Object.assign(existing, input))
    }
    const article: ArticleDetail = {
      ...input,
      id: entry().id,
      author: host,
      cover: input.cover || '',
      publishDate: new Date().toISOString(),
      views: 0,
      likes: 0,
      comments: 0,
      favorites: 0,
      isLiked: false,
      isFavorited: false,
    }
    articles.unshift(article)
    host.stats = {
      articles: articles.length,
      categories: groupList('categories', false).length,
      tags: groupList('tags', false).length,
    }
    return respond(demoArticle(article))
  }
  if (url === '/articles' && method === 'get') {
    const { keyword = '', category, tag, page = 1, pageSize = 10 } = params
    const list = published()
      .map(demoArticle)
      .map((a) => ({ ...a, pinned: !!params.feed && a.pinned }))
      .sort(pinnedFirst)
      .filter(
        (a) =>
          (!params.favorited || a.isFavorited) &&
          (!category || a.category === category) &&
          (!tag || a.tags.includes(tag)) &&
          [a.title, a.summary, a.content, a.category, ...a.tags].some((value) =>
            value?.toLowerCase().includes(keyword.trim().toLowerCase()),
          ),
      )
    return respond({ list: list.slice((page - 1) * pageSize, page * pageSize), total: list.length })
  }
  const [, kind, id, operation] = url.split('/')
  if (kind === 'articles') {
    const article = articles.find((a) => a.id === id)
    if (!article) return respond(null, 404, '没有这篇文章')
    const thread = (comments[id] ??= [])
    if (!operation) {
      if (article.status && article.status !== 'approved') return respond(null, 404, '文章未发布')
      article.views++
      demoTrend[demoTrend.length - 1].views++
      return respond(demoArticle(article))
    }
    if (operation === 'comments') {
      if (method === 'get') return respond(thread)
      const { content, parentId } = submit()
      const next: Comment = { ...entry(), content, likes: 0, replies: [] }
      const parent = thread.find((c) => c.id === parentId)
      if (parent) (parent.replies ??= []).push(next)
      else thread.unshift(next)
      article.comments++
      return respond(next)
    }
    if (operation === 'favorite') {
      demoFavorite(article, !demoArticle(article).isFavorited)
      return respond(demoArticle(article))
    }
    if (operation === 'like') {
      article.isLiked = !article.isLiked
      article.likes += article.isLiked ? 1 : -1
      return respond(demoArticle(article))
    }
  }
  if (kind === 'comments') {
    for (const [key, thread] of Object.entries(comments)) {
      for (const list of [thread, ...thread.map((c) => c.replies ?? [])]) {
        const item = list.find((c) => c.id === id)
        if (!item) continue
        if (method === 'delete') {
          const article = articles.find((a) => a.id === key)
          if (article) article.comments -= 1 + (item.replies?.length ?? 0)
          list.splice(list.indexOf(item), 1)
        }
        if (operation === 'like') {
          item.isLiked = !item.isLiked
          item.likes += item.isLiked ? 1 : -1
        }
        if (operation === 'report') item.isReported = true
        return respond(item)
      }
    }
  }
  if (url === '/guestbook/messages') {
    if (method === 'get') return respond(letters)
    const letter = { ...entry(), content: submit().content }
    letters.unshift(letter)
    return respond(letter)
  }
  if (url === '/auth/me') {
    if (method === 'put') {
      const { name, bio, avatar, socials } = submit()
      Object.assign(visitor, {
        name: name ?? visitor.name,
        bio: bio ?? visitor.bio,
        avatar: avatar ?? visitor.avatar,
        socials: socials ?? visitor.socials,
      })
    }
    return respond(visitor)
  }
  if ((url === '/auth/register' || url === '/auth/password/reset') && submit().code !== '123456')
    return respond(null, 400, '本地演示验证码为 123456')
  if (url === '/auth/register' || url === '/auth/login')
    return respond({ token: 'demo', user: visitor })
  if (url.startsWith('/auth/') && url.endsWith('/code'))
    return respond({ delivery: 'mock', debugCode: '123456' })
  if (url === '/auth/logout' || url === '/auth/password/reset') return respond(null)
  return respond(null, 404, '演示模式暂未提供此功能')
}
