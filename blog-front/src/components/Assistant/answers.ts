import { create } from 'zustand'
import { getArticles } from '../../api/article'
import request from '../../utils/request'
import { readChatStream } from './stream'
import type { ArticleDetail, ArticleSummary } from '../../types/api'
import { chapters } from '../../views/Drive/chapters'
import type { Route } from '../../types/route'

export const useOpenNote = create<{ note?: ArticleDetail }>(() => ({}))
export type Destination = { title: string; caption: string; route: Route; image: string }
export type Reply = {
  answer: string
  card?: Destination
  fallback?: boolean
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

export function keywords(text: string) {
  return (
    text
      .toLowerCase()
      .replace(
        /(帮我|我想|有没有|有写|有关|关于|相关|最近|最新|推荐|介绍|文章|有什么|看看|一篇|找找|请问|随便|换一篇|再来|总结|摘要|哪些|怎么|什么|这篇|一下|有|找|写|的|吗|呢|吧|看|读)/g,
        ' ',
      )
      .match(/[\p{L}\d.+#-]+/gu)
      ?.filter((s) => s.length > 1) ?? []
  )
}

export function chooseArticle(list: ArticleSummary[], question: string, history: Turn[]) {
  const terms = keywords(question)
  const seen = new Set(
    history.map((h) => h.card?.route).map((r) => (r?.name === 'article' ? r.params.id : '')),
  )
  const scores = list
    .filter((a) => !a.status || a.status === 'approved')
    .map((a) => {
      const title = [a.title, a.category, ...a.tags].join(' ').toLowerCase()
      const score = terms.reduce(
        (total, t) => total + (title.includes(t) ? 5 : a.summary.toLowerCase().includes(t) ? 2 : 0),
        0,
      )
      return { a, score }
    })
  if (terms.length && scores.some((s) => s.score)) scores.sort((x, y) => y.score - x.score)
  else if (terms.length) return
  const best = scores.filter((s) => s.score === scores[0].score)
  return (best.find((s) => !seen.has(s.a.id)) ?? best[0])?.a
}

function articleReply(a: ArticleSummary): Reply {
  return {
    answer: a.summary || '点开卡片阅读原文。',
    card: {
      title: a.title,
      caption: [a.category, a.publishDate.slice(0, 10)].filter(Boolean).join(' · '),
      route: { name: 'article', params: { id: a.id } },
      image: a.cover || '',
    },
  }
}

export async function answer({
  question,
  history,
  island,
  ai,
  current,
  signal,
  onText,
}: Query): Promise<Reply> {
  const direct = island ? guide(question, history) : undefined
  if (direct) return direct
  if (!ai && /^(你好|嗨|hi|hello|你是谁)[！!。？?]*$/i.test(question))
    return {
      answer: island
        ? '我是灯塔船长。可以带你逛岛，也可以帮你找文章。'
        : '我是纸仔。告诉我一个话题，我帮你翻翻博客。',
    }
  const note = current && (!current.status || current.status === 'approved') ? current : undefined
  const contextual =
    note &&
    !/推荐|找|换一篇|最新|再来/.test(question) &&
    (ai || /总结|这篇|摘要|摘一句|主要讲|原文/.test(question))
  let reply: Reply
  if (contextual) {
    const sentence = note.content
      .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
      .split(/[\n。！？]/)
      .map((s) => s.trim())
      .find((s) => s.length >= 12 && !/^[#<`]/.test(s))
    reply = {
      answer:
        /摘一句/.test(question) && sentence
          ? '「' + sentence.slice(0, 120) + '」'
          : note.summary || sentence || '这篇文章还没有摘要。',
    }
  } else {
    const last = history.at(-1)?.card
    const lastId = last?.route.name === 'article' ? last.route.params.id : undefined
    const follow = lastId && /这篇|它的|主要讲|总结一下/.test(question)
    const terms = keywords(question)
    const list = (await getArticles({ pageSize: 30 }, true)).data.data.list
    const candidates =
      note && /推荐|换一篇|再来/.test(question) ? list.filter((a) => a.id !== note.id) : list
    let match = follow
      ? list.find((a) => a.id === lastId)
      : chooseArticle(candidates, question, history)
    if (!match && terms.length && !signal.aborted) {
      const results = (await getArticles({ pageSize: 5, keyword: terms[0] }, true)).data.data.list
      match = results[0]
    }
    if (match && (!match.status || match.status === 'approved')) reply = articleReply(match)
    else
      reply = {
        answer: '没找到匹配的公开文章。可以换个关键词，或试试「最新文章」。',
        card: {
          title: '搜索全站',
          caption: '按关键词继续查找',
          image: '/notes/4.webp',
          route: { name: 'search', params: { query: terms.join(' ') || question } },
        },
      }
  }
  if (!ai || signal.aborted || (contextual && /摘一句/.test(question))) return reply
  const sources = reply.card?.route.name === 'article' ? [reply.card.route.params.id] : []
  if (contextual) sources.push(note.id)
  let partial = ''
  try {
    const { data } = await request.post<ReadableStream<Uint8Array>>(
      '/assistant/chat',
      {
        question,
        stream: true,
        island,
        sources,
        history: history
          .slice(-2)
          .map(({ question, answer }) => ({ question, answer: answer.slice(0, 950) })),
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
    const text = await readChatStream(data, signal, (value) => {
      partial = value
      onText?.(value)
    })
    return { ...reply, answer: text }
  } catch {
    if (partial.trim()) return { ...reply, answer: partial, interrupted: true }
  }
  return { ...reply, fallback: true }
}
