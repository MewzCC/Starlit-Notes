import axios from 'axios'
import { describe, expect, it } from 'vitest'
import { demoAdapter } from './adapter'

const client = axios.create({ adapter: demoAdapter })
describe('isolated island demo', () => {
  it('maintains publication status and the dashboard while editing and deleting', async () => {
    const stats = async () => (await client.get('/admin/dashboard')).data.data
    const before = await stats()
    expect(before.trend).toHaveLength(30)
    const input = {
      title: '临时测试',
      category: '前端开发',
      content: '原文',
      tags: ['React'],
      summary: '摘要',
    }
    const { id } = (await client.post('/articles', input)).data.data
    const path = '/admin/articles/' + id
    expect((await stats()).posts).toBe(before.posts + 1)
    await client.post(path + '/unpublish')
    await client.put(path, { ...input, title: '修改后' })
    const draft = (await client.get(path)).data.data
    expect(draft).toMatchObject({ id, title: '修改后', status: 'draft', views: 0 })
    expect((await stats()).posts).toBe(before.posts)
    await client.post(path + '/approve')
    await client.delete(path)
    expect((await stats()).posts).toBe(before.posts)
  })
  it('saves and restores each assistant independently of the model and the other assistant', async () => {
    const path = '/admin/ai/personas'
    const read = async () => (await client.get(path)).data.data
    const { defaults } = await read()
    const model = (await client.get('/admin/ai')).data
    const classic = { role: '编辑', prompt: '简要介绍文章。' }
    const island = { role: '向导', prompt: '推荐一个景点。' }
    await client.put(path + '/classic', classic)
    await client.put(path + '/island', island)
    expect(await read()).toEqual({ personas: { classic, island }, defaults })
    await client.put(path + '/classic', defaults.classic)
    expect((await read()).personas).toEqual({ classic: defaults.classic, island })
    await client.put(path + '/island', defaults.island)
    expect((await client.get('/admin/ai')).data).toEqual(model)
  })
  it('keeps empty groups private and transfers articles before deleting their category', async () => {
    const path = '/admin/categories'
    const create = async (name: string) => (await client.post(path, { name })).data.data
    const a = await create('相册')
    const b = await create('新分类')
    expect((await client.post(path, { name: ' 相册 ' })).data.code).toBe(409)
    expect((await client.get('/meta/categories')).data.data).not.toContainEqual(
      expect.objectContaining({ name: '相册' }),
    )
    const { data: post } = await client.post('/articles', {
      title: '一张照片',
      content: '风景',
      summary: '风景',
      category: a.name,
      tags: ['摄影'],
    })
    await client.put(path + '/' + a.id, { name: '影集' })
    const read = async () => (await client.get('/articles/' + post.data.id)).data.data
    expect((await read()).category).toBe('影集')
    expect((await client.delete(path + '/' + a.id)).data.code).toBe(409)
    await client.delete(path + '/' + a.id, { params: { moveTo: b.id } })
    expect((await read()).category).toBe(b.name)
    expect((await client.get(path)).data.data).toContainEqual({ ...b, count: 1 })
    const empty = await create('未使用')
    expect((await client.delete(path + '/' + empty.id)).data.code).toBe(200)
  })
  it('registers custom tags, keeps empty names private and merges without duplicate links', async () => {
    const path = '/admin/tags'
    const source = (await client.post(path, { name: ' 露营 ' })).data.data
    expect((await client.post(path, { name: '露营' })).data.code).toBe(409)
    expect((await client.get('/meta/tags')).data.data).not.toContainEqual(
      expect.objectContaining({ name: '露营' }),
    )
    const article = (
      await client.post('/articles', {
        title: '山中',
        category: '日记',
        tags: ['露营', 'Tent', 'tent', '散步'],
      })
    ).data.data
    const read = async () => (await client.get('/articles/' + article.id)).data.data.tags
    const target = (await client.get(path)).data.data.find(
      (t: { name: string }) => t.name === 'Tent',
    )
    expect(target.count).toBe(1)
    await client.put(path + '/' + source.id, { name: '野营' })
    expect(await read()).toEqual(['野营', 'Tent', '散步'])
    expect((await client.delete(path + '/' + source.id)).data.code).toBe(409)
    await client.delete(path + '/' + source.id, { params: { moveTo: target.id } })
    expect(await read()).toEqual(['Tent', '散步'])
    expect((await client.get(path)).data.data).toContainEqual(target)
  })
  it('publishes to the in-memory reader, feed and metadata', async () => {
    const input = {
      title: '窗外',
      content: '雨停了',
      category: '手记',
      tags: ['天气'],
      summary: '一场小雨',
    }
    const article = (await client.post('/articles', input)).data.data
    expect((await client.get('/articles/' + article.id)).data.data).toMatchObject(input)
    expect((await client.get('/articles')).data.data.list[0].id).toBe(article.id)
    expect((await client.get('/meta/categories')).data.data).toContainEqual({
      id: '手记',
      name: '手记',
      count: 1,
    })
    expect((await client.get('/meta/tags')).data.data).toContainEqual({
      id: '天气',
      name: '天气',
      count: 1,
    })
  })
  it('supports the category routes, tag labels, search and pagination', async () => {
    const { data: categories } = await client.get('/meta/categories')
    const { data: tags } = await client.get('/meta/tags')
    for (const { id, count } of categories.data) {
      const { data } = await client.get('/articles', { params: { category: id } })
      expect(data.data.total).toBe(count)
    }
    for (const { name, count } of tags.data) {
      const { data } = await client.get('/articles', { params: { tag: name } })
      expect(data.data.total).toBe(count)
    }
    const { data } = await client.get('/articles', {
      params: { keyword: 'three.js', page: 2, pageSize: 1 },
    })
    expect(data.data.total).toBe(2)
    expect(data.data.list).toHaveLength(1)
    expect(data.data.list[0].id).toBe('responsive-camera')
  })
  it('keeps posted messages, replies and reactions in browser memory', async () => {
    const path = '/articles/crossing-clouds'
    const before = (await client.get(path)).data.data
    const { data: post } = await client.post(path + '/comments', { content: '在岛上见' })
    const id = post.data.id
    await client.post(path + '/comments', { content: '收到', parentId: id })
    await client.post('/comments/' + id + '/like')
    const thread = (await client.get(path + '/comments')).data.data[0]
    expect(thread.likes).toBe(1)
    expect(thread.replies[0].content).toBe('收到')
    expect((await client.get(path)).data.data.comments).toBe(before.comments + 2)
    await client.delete('/comments/' + id)
    expect((await client.get(path)).data.data.comments).toBe(before.comments)
    for (const [method, key] of [
      ['like', 'isLiked'],
      ['favorite', 'isFavorited'],
    ]) {
      await client.post(path + '/' + method)
      expect((await client.get(path)).data.data[key]).not.toBe(before[key])
      await client.post(path + '/' + method)
      expect((await client.get(path)).data.data[key]).toBe(before[key])
    }
    await client.post('/guestbook/messages', { content: '演示信件' })
    expect((await client.get('/guestbook/messages')).data.data[0].content).toBe('演示信件')
  })
  it('returns demo identity without echoing submitted account data and handles unsupported requests locally', async () => {
    const { data } = await client.post('/auth/login', {
      username: 'demo-form',
      password: 'test-only',
    })
    expect(data.data.user.name).toBe('小岛访客')
    expect(JSON.stringify(data)).not.toContain('test-only')
    expect((await client.get('/not-implemented')).data.code).toBe(404)
  })
})
