import { expect, it } from 'vitest'
import { inspectDocument } from './seo'
import { urlToRoute } from '../utils/routing'

it('identifies the SEO route', () => {
  expect(urlToRoute('?page=admin&tab=seo')).toEqual({ name: 'admin', params: { tab: 'seo' } })
})
it('rejects SPA fallback and mismatched origins even with 200 responses', () => {
  const base = 'https://example.com'
  expect(inspectDocument('/rss.xml', '<html/>', base)).toBe('格式错误')
  expect(
    inspectDocument(
      '/sitemap.xml',
      '<urlset><url><loc>https://old.example/</loc></url></urlset>',
      base,
    ),
  ).toBe('域名不匹配')
  expect(inspectDocument('/robots.txt', 'Sitemap: ' + base + '/sitemap.xml', base)).toBe('地址正确')
  expect(
    inspectDocument(
      '/rss.xml',
      '<rss><channel><link>https://example.com/</link></channel></rss>',
      base,
    ),
  ).toBe('正常 · 0 篇')
})
