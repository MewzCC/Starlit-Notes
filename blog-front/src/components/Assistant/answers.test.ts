import { afterEach, expect, it, vi } from 'vitest'
import { articles } from '../../demo/fixtures'
import request from '../../utils/request'
import { answer, chooseArticle, type Turn } from './answers'

vi.mock('../../utils/request', () => ({ default: { post: vi.fn() } }))
vi.mock('../../api/article', () => ({
  getArticles: vi.fn(async () => ({ data: { data: { list: articles } } })),
}))
afterEach(() => vi.clearAllMocks())

const base = {
  history: [] as Turn[],
  island: false,
  ai: false,
  signal: new AbortController().signal,
}
it('matches a topic, omits rejected articles, and changes recommendations', async () => {
  const question = '有写海边的文章吗？'
  const reply = await answer({ ...base, question })
  expect(reply.card?.route).toEqual({ name: 'article', params: { id: 'night-sea' } })
  const hidden = { ...articles[0], status: 'rejected' as const }
  expect(chooseArticle([hidden], '最新文章', [])).toBeUndefined()
  const next = await answer({ ...base, question: '换一篇', history: [{ question, ...reply }] })
  expect(next.card?.route).not.toEqual(reply.card?.route)
  expect(request.post).not.toHaveBeenCalled()
})

it('keeps station navigation local and follows the previous destination', async () => {
  const question = '带我逛逛'
  const first = await answer({ ...base, question, island: true, ai: true })
  expect(first.card?.route.name).toBe('library')
  const second = await answer({
    ...base,
    question: '下一站',
    island: true,
    history: [{ question, ...first }],
  })
  expect(second.card?.route.name).toBe('experiments')
  expect(request.post).not.toHaveBeenCalled()
})

it('uses the current article without incrementing its views and falls back on model failure', async () => {
  const current = articles[3]
  const local = await answer({ ...base, current, question: '摘一句话' })
  expect(current.content).toContain(local.answer.slice(1, -1))
  vi.mocked(request.post).mockRejectedValueOnce(new Error('unavailable'))
  const result = await answer({ ...base, question: '总结这篇', current, ai: true })
  expect(result.answer).toBe(current.summary)
  expect(result.fallback).toBe(true)
  expect(request.post).toHaveBeenCalledWith(
    '/assistant/chat',
    expect.objectContaining({ sources: [current.id] }),
    expect.anything(),
  )
})

it('sends only the last two turns and public article IDs to the configured service', async () => {
  vi.mocked(request.post).mockResolvedValueOnce({
    data: new ReadableStream({
      start(controller) {
        controller.enqueue(
          new TextEncoder().encode('data: {"text":"模型回答"}\n\ndata: [DONE]\n\n'),
        )
        controller.close()
      },
    }),
  })
  const history = ['one', 'two', 'three'].map((question) => ({ question, answer: 'ok' }))
  const result = await answer({
    ...base,
    history,
    current: articles[0],
    question: '总结这篇',
    ai: true,
  })
  expect(result.answer).toBe('模型回答')
  expect(request.post).toHaveBeenCalledWith(
    '/assistant/chat',
    {
      question: '总结这篇',
      stream: true,
      island: false,
      sources: [articles[0].id],
      history: history.slice(1),
    },
    expect.anything(),
  )
})
