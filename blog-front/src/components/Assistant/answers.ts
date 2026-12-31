import { create } from 'zustand'
import { publishTime } from '../../utils/publishTime'
import type { Reference } from '../../api/knowledge'
import request from '../../utils/request'
import { readChatStream } from './stream'
import type { ArticleDetail } from '../../types/api'
import { chapters } from '../../views/Drive/chapters'
import type { Route } from '../../types/route'

export const useOpenNote = create<{
  note?: ArticleDetail
  citation?: { id: string; line: number }
}>(() => ({}))
export type Destination = { title: string; caption: string; route: Route; image: string }
export function articleCards(turn: Turn): Destination[] {
  if (
    !/最新|最近|推荐|换一篇|再来一篇|文章|随笔|博文|原文|阅读|打开|跳转|哪篇|前端开发|生活随笔|发布|发文|发表/.test(
      turn.question,
    )
  )
    return []
  const cards: Destination[] = []
  const ids = new Set<string>()
  for (const ref of turn.references ?? []) {
    if (ref.kind !== 'article' || ids.has(ref.id)) continue
    ids.add(ref.id)
    cards.push({
      title: ref.title,
      caption: publishTime(ref.publishDate) || ref.category || '阅读原文',
      image: ref.cover ?? '',
      route: { name: 'article', params: { id: ref.id } },
    })
    if (cards.length === 3) break
  }
  return cards
}
export type Reply = {
  answer: string
  references?: Reference[]
  card?: Destination
  interrupted?: boolean
}
export type Turn = Reply & { question: string }
type Query = {
  question: string
  history: Turn[]
  island: boolean
  ai: boolean
  current?: ArticleDetail
  onText?: (text: string) => void
  onReferences?: (refs: Reference[]) => void
  signal: AbortSignal
}

const stops = [
  {
    id: 'notes',
    label: '书店',
    title: '书店 · 文章书架',
    caption: '翻一翻最近更新的文章',
    image: '4',
    pattern: /书店|书架/,
  },
  {
    id: 'work',
    label: '车库',
    title: '车库 · 创作实验',
    caption: '看看代码与交互实验',
    image: '2',
    pattern: /车库|创作实验室/,
  },
  {
    id: 'category',
    label: '风车',
    title: '风车 · 分类',
    caption: '按分类挑选文章',
    image: '5',
    pattern: /风车|全部分类/,
  },
  {
    id: 'tag',
    label: '集市',
    title: '集市 · 标签',
    caption: '按话题找文章',
    image: '0',
    pattern: /集市|全部标签/,
  },
  {
    id: 'about',
    label: '灯塔',
    title: '灯塔 · 关于我',
    caption: '认识这座小岛的主人',
    image: '1',
    pattern: /关于我|博主|岛主|作者是谁|去灯塔/,
  },
  {
    id: 'archive',
    label: '营地',
    title: '营地 · 归档',
    caption: '按时间翻阅往期文章',
    image: '3',
    pattern: /营地|归档/,
  },
] as const
function guide(question: string, history: Turn[]): Reply | undefined {
  const last = history.at(-1)?.card
  const next = stops.findIndex((s) => s.title === last?.title) + 1
  const stop = /下一站|带我逛|岛上有什么|怎么逛|游览路线/.test(question)
    ? stops[next % stops.length]
    : stops.find((s) => s.pattern.test(question))
  if (!stop) return
  const following = stops[(stops.indexOf(stop) + 1) % stops.length]
  return {
    answer:
      '这一站去' + stop.label + '，' + stop.caption + '。\n接下来可以去' + following.label + '。',
    card: {
      title: stop.title,
      caption: stop.label + '　→　' + following.label,
      image: '/notes/' + stop.image + '.webp',
      route: chapters[stop.id],
    },
  }
}

// Leave space for the current question and metadata under the API's 16 MiB body limit.
function chatHistory(history: Turn[]) {
  const encoder = new TextEncoder()
  const pairs = []
  let remaining = 15 * 1024 * 1024
  for (let i = history.length - 1; i >= 0; i--) {
    const { question, answer } = history[i]
    const pair = { question, answer }
    remaining -= encoder.encode(JSON.stringify(pair)).length + 1
    if (remaining < 0) break
    pairs.push(pair)
  }
  return pairs.reverse()
}

export async function answer({
  question,
  history,
  island,
  ai,
  current,
  signal,
  onText,
  onReferences,
}: Query): Promise<Reply> {
  const direct =
    island &&
    (!ai ||
      /^(带我逛逛?|下一站|岛上有什么|怎么逛|游览路线|(?:去|打开|前往)(?:书店|书架|车库|风车|集市|灯塔|营地)|书店|车库|风车|集市|灯塔|营地)[！!。？?]*$/.test(
        question,
      )) &&
    !/怎么|如何|文章|资料|知识库|教程|总结|为什么|推荐|最新|最近/.test(question)
      ? guide(question, history)
      : undefined
  if (direct) return direct
  if (!ai && /^(你好|嗨|hi|hello|你是谁|谢谢)[！!。？?]*$/i.test(question))
    return {
      answer: island
        ? '我是灯塔船长。可以带你逛岛，也可以帮你找文章。'
        : '我是纸仔。告诉我一个话题，我帮你翻翻博客。',
    }
  const note = current && (!current.status || current.status === 'approved') ? current : undefined
  if (note && /^摘一句/.test(question)) {
    const sentence = note.content
      .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
      .split(/[\n。！？]/)
      .map((s) => s.trim())
      .find((s) => s.length >= 12 && !/^[#<`]/.test(s))
    return {
      answer: sentence
        ? '「' + sentence.slice(0, 120) + '」'
        : note.summary || '这篇文章还没有摘要。',
    }
  }
  const previous = history.at(-1)?.references ?? []
  const ids = [...new Set(previous.map((v) => v.id))]
  const articleIds = [...new Set(previous.filter((v) => v.kind === 'article').map((v) => v.id))]
  const ordinal = question.match(/第([一二三四五六七八九十]|10|[1-9])篇/)?.[1]
  const num = ordinal ? Number(ordinal) || ' 一二三四五六七八九十'.indexOf(ordinal) : 0
  const follow = /它|上面|上篇|刚才|继续|具体说|详细说|展开|再讲|上一个/.test(question)
  const currentQuestion =
    /这篇|本文|文中|总结|摘要|主要讲|原文|发布时间|发布日期|发文时间|什么时候发|哪天发|几点发/.test(
      question,
    )
  const related =
    /推荐.*(类似|相关|相似|同类)|再推荐一篇|再来一篇|换一篇|类似.*推荐|相关.*文章|相似.*文章/.test(
      question,
    )
  const focus = num
    ? (articleIds.length ? articleIds : ids)[num - 1]
    : related
      ? (note?.id ?? articleIds[0])
      : follow
        ? (ids[0] ?? note?.id)
        : currentQuestion
          ? (note?.id ?? ids[0])
          : undefined
  if (num && !focus) return { answer: '上一轮没有这么多篇资料。可以直接告诉我想看的标题。' }
  const sources = focus ? [focus] : []
  const skip = /换一篇|再来一篇|再推荐一篇/.test(question)
    ? [
        ...new Set(
          [note?.id, ...history.map((v) => v.references?.[0]?.id)].filter((v): v is string => !!v),
        ),
      ].slice(-10)
    : []
  let references: Reference[] = []
  let partial = ''
  try {
    const { data } = await request.post<ReadableStream<Uint8Array>>(
      '/assistant/chat',
      {
        question,
        stream: true,
        knowledge: true,
        timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        utcOffsetMinutes: -new Date().getTimezoneOffset(),
        ...(skip.length ? { skip } : {}),
        island,
        sources,
        history: chatHistory(history),
      },
      {
        silentError: true,
        timeout: 95000,
        signal,
        responseType: 'stream',
        adapter:
          import.meta.env.DEV && import.meta.env.MODE === 'demo'
            ? request.defaults.adapter
            : 'fetch',
      },
    )
    const text = await readChatStream(
      data,
      signal,
      (value) => {
        partial = value
        onText?.(value)
      },
      (hits) => {
        references = hits
        onReferences?.(hits)
      },
    )
    return { references, answer: text }
  } catch {
    if (partial.trim()) return { references, answer: partial, interrupted: true }
  }
  return { answer: '对话服务暂时不可用，请稍后重试。' }
}
