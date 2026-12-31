import { afterEach, expect, it, vi } from 'vitest'
import { articles } from '../../demo/fixtures'
import request from '../../utils/request'
import { answer, articleCards, type Turn } from './answers'

vi.mock('../../utils/request', () => ({ default: { post: vi.fn() } }))
afterEach(() => vi.clearAllMocks())

const base = {
  history: [] as Turn[],
  island: false,
  ai: false,
  signal: new AbortController().signal,
}
it('retrieves passages without a model and tracks sources across questions', async () => {
  const refs = articles.slice(0, 2).map((a) => ({
    kind: 'article',
    title: a.title,
    id: a.id,
    text: a.summary,
    line: 3,
    heading: '',
    score: 1,
  }))
  const mock = () =>
    vi.mocked(request.post).mockResolvedValueOnce({
      data: new ReadableStream({
        start(controller) {
          controller.enqueue(
            new TextEncoder().encode(
              'data: ' +
                JSON.stringify({ references: refs }) +
                '\n\ndata: {"text":"原文 [1]"}\n\ndata: [DONE]\n\n',
            ),
          )
          controller.close()
        },
      }),
    })
  mock()
  const question = '海边的文章'
  const reply = await answer({ ...base, question })
  expect(reply.references).toEqual(refs)
  expect(reply.answer).toBe('原文 [1]')
  const article = {
    ...reply.references![0],
    publishDate: '2026-12-30T17:15:00Z',
    cover: '/notes/1.webp',
  }
  const cards = articleCards({
    question: '最新文章',
    answer: '推荐',
    references: [{ ...article, kind: 'faq' }, article, article, reply.references![1]],
  })
  expect(cards).toHaveLength(2)
  expect(cards[0]).toEqual({
    title: article.title,
    image: article.cover,
    caption: '2026-12-31 01:15',
    route: { name: 'article', params: { id: article.id } },
  })
  expect(articleCards({ question: '解释一下检索原理', ...reply })).toHaveLength(0)
  const history = [{ question, ...reply }]
  mock()
  await answer({ ...base, question: '第二篇讲了什么', history })
  expect(request.post).toHaveBeenLastCalledWith(
    '/assistant/chat',
    expect.objectContaining({ knowledge: true, sources: [refs[1].id] }),
    expect.anything(),
  )
  mock()
  await answer({ ...base, question: '换一篇', history })
  expect(request.post).toHaveBeenLastCalledWith(
    '/assistant/chat',
    expect.objectContaining({ skip: [refs[0].id] }),
    expect.anything(),
  )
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

it('uses the current article ID and reports service failure without bypassing exclusions', async () => {
  const current = articles[3]
  const local = await answer({ ...base, current, question: '摘一句话' })
  expect(current.content).toContain(local.answer.slice(1, -1))
  vi.mocked(request.post).mockRejectedValueOnce(new Error('unavailable'))
  const result = await answer({ ...base, question: '总结这篇', current, ai: true })
  expect(result.answer).toContain('暂时不可用')
  expect(request.post).toHaveBeenCalledWith(
    '/assistant/chat',
    expect.objectContaining({ sources: [current.id] }),
    expect.anything(),
  )
})

it('sends complete turns, time zone and public article IDs to the configured service', async () => {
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
  const history = Array.from({ length: 30 }, (_, i) => ({
    question: String(i),
    answer: '好'.repeat(3000),
  }))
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
    expect.objectContaining({
      question: '总结这篇',
      stream: true,
      knowledge: true,
      island: false,
      sources: [articles[0].id],
      history,
      timeZone: expect.any(String),
      utcOffsetMinutes: expect.any(Number),
    }),
    expect.anything(),
  )
})
