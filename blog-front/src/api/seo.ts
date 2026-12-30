import request from '../utils/request'

export type SeoSettings = Record<
  'title' | 'description' | 'keywords' | 'google' | 'bing' | 'baidu' | 'origin' | 'previous',
  string
>
export type SeoPost = { id: string; title: string; issues: string[] }
export type SeoStats = {
  settings: SeoSettings
  counts: { kind: 'search' | 'bot'; engine: string; hits: number }[]
  posts: SeoPost[]
}
export type LinkCheck = { url: string; status: 'ok' | 'broken' | 'unknown'; detail: string }
export async function getSeo(days: number, signal: AbortSignal) {
  return (
    await request.get<{ data: SeoStats }>('/admin/seo', {
      params: { days },
      signal,
      silentError: true,
    })
  ).data.data
}
export async function saveSeo(settings: SeoSettings) {
  return (await request.put<{ data: SeoSettings }>('/admin/seo', settings)).data.data
}
export async function scanBatch(id: string, offset: number, signal: AbortSignal) {
  return (
    await request.get<{ data: { results: LinkCheck[]; total: number } }>('/admin/seo/links', {
      params: { id, offset },
      signal,
      silentError: true,
    })
  ).data.data
}

export const documents = ['/sitemap.xml', '/rss.xml', '/robots.txt']
export function inspectDocument(path: string, body: string, origin: string) {
  if (path === '/robots.txt')
    return body.split(/\r?\n/).some((line) => line.trim() === 'Sitemap: ' + origin + '/sitemap.xml')
      ? '地址正确'
      : '未找到本站地图'
  const xml = new DOMParser().parseFromString(body, 'application/xml')
  const feed = path === '/rss.xml'
  if (
    xml.documentElement.localName !== (feed ? 'rss' : 'urlset') ||
    xml.querySelector('parsererror')
  )
    return '格式错误'
  const links = Array.from(xml.querySelectorAll(feed ? 'channel > link, item > link' : 'url > loc'))
  if (
    !links.length ||
    links[0].textContent !== origin + '/' ||
    links.some((link) => !link.textContent?.startsWith(origin + '/'))
  )
    return '域名不匹配'
  return feed ? '正常 · ' + (links.length - 1) + ' 篇' : '正常 · ' + links.length + ' 个网址'
}
export async function inspectSite(origin: string, signal: AbortSignal) {
  return Promise.all(
    documents.map(async (path) => {
      try {
        const response = await fetch(path, {
          cache: 'no-store',
          credentials: 'omit',
          signal: AbortSignal.any([signal, AbortSignal.timeout(10000)]),
        })
        if (!response.ok) return 'HTTP ' + response.status
        const mime = response.headers.get('content-type') || ''
        if (!mime.includes(path.endsWith('xml') ? 'xml' : 'text/plain')) return '类型错误'
        return inspectDocument(path, await response.text(), origin)
      } catch {
        return '无法访问'
      }
    }),
  )
}
