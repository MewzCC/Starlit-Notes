import type { AxiosAdapter } from 'axios'
import type { Comment } from '../types/api'
import { articles, categories, comments, host, letters, tags, visitor } from './fixtures'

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
  const entry = () => ({
    id: crypto.randomUUID?.() ?? String(Date.now()),
    createdAt: new Date().toLocaleDateString('zh-CN'),
    user: visitor,
  })
  const submit = () => JSON.parse(config.data)
  if (url === '/site/settings')
    return respond({ enableGuestbook: true, enableSocials: true, enableUserEdit: false })
  if (url === '/blogger/profile') return respond(host)
  if (url === '/meta/categories') return respond(categories)
  if (url === '/meta/tags') return respond(tags)
  if (url === '/articles' && method === 'get') {
    const { keyword = '', category, tag, page = 1, pageSize = 10 } = params
    const list = articles.filter(
      (a) =>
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
    if (!operation) return respond(article)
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
      article.isFavorited = !article.isFavorited
      article.favorites += article.isFavorited ? 1 : -1
      return respond(article)
    }
    if (operation === 'like') {
      article.isLiked = !article.isLiked
      article.likes += article.isLiked ? 1 : -1
      return respond(article)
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
        if (operation === 'like') item.likes++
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
