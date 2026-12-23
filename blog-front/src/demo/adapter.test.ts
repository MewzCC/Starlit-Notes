import axios from 'axios'
import { describe, expect, it } from 'vitest'
import { demoAdapter } from './adapter'

const client = axios.create({ adapter: demoAdapter })
describe('isolated island demo', () => {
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
