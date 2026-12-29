import { useCallback, useEffect, useRef, useState } from 'react'
import type { CreateArticleRequest } from '../../types/api'

export type Draft = CreateArticleRequest & { id: string; updated: number; cover: string }
export const blankDraft = (): Draft => ({
  id: crypto.randomUUID?.() ?? String(Date.now()),
  updated: 0,
  title: '',
  content: '',
  category: '',
  tags: [],
  cover: '',
  summary: '',
})

export function summaryOf(content: string) {
  return content
    .replace(/!\[[^\]]*\]\([^)]+\)/g, '')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/^[#>\s*-]+/gm, ' ')
    .replace(/[*_`~]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 140)
}

export function uniqueTags(values: string[]) {
  const names = new Map<string, string>()
  for (const value of values) {
    const name = value.trim()
    if (name && !names.has(name.toLowerCase())) names.set(name.toLowerCase(), name)
  }
  return [...names.values()]
}

export function prepareArticle(draft: Draft): CreateArticleRequest {
  const title = draft.title.trim(),
    category = draft.category.trim()
  const tags = uniqueTags(draft.tags)
  const summary = draft.summary.trim() || summaryOf(draft.content)
  if (!title) throw new Error('请填写文章标题')
  if (!draft.content.trim()) throw new Error('请填写正文')
  if (!category) throw new Error('请选择或输入分类')
  if (!tags.length) throw new Error('请至少添加一个标签')
  if (category.length > 255 || tags.some((tag) => tag.length > 255))
    throw new Error('分类和单个标签最多 255 个字符')
  if (!summary) throw new Error('请填写文章摘要')
  return { title, category, tags, summary, cover: draft.cover, content: draft.content }
}

export function readDrafts(prefix: string) {
  const items: Draft[] = []
  for (const key of Object.keys(localStorage)) {
    if (!key.startsWith(prefix)) continue
    try {
      const item = JSON.parse(localStorage.getItem(key) || 'null')
      if (
        item &&
        key === prefix + item.id &&
        ['title', 'content', 'cover', 'category', 'summary'].every(
          (k) => typeof item[k] === 'string',
        ) &&
        Array.isArray(item.tags) &&
        item.tags.every((t: unknown) => typeof t === 'string')
      )
        items.push(item)
    } catch {
      /* Ignore malformed records without overwriting them. */
    }
  }
  return items.sort((a, b) => b.updated - a.updated)
}

export function useDrafts(prefix: string, initial?: Draft) {
  const [draft, setDraft] = useState<Draft>(() => {
    try {
      return readDrafts(prefix)[0] ?? initial ?? blankDraft()
    } catch {
      return initial ?? blankDraft()
    }
  })
  const [status, setStatus] = useState<'dirty' | 'saved' | 'error' | 'empty'>(
    draft.updated ? 'saved' : 'empty',
  )
  const pending = useRef<Draft>()
  const update = (patch: Partial<CreateArticleRequest>) => {
    const next = { ...draft, ...patch, updated: Date.now() }
    pending.current = next
    setDraft(next)
    setStatus('dirty')
  }
  const save = useCallback(() => {
    const item = pending.current
    if (!item) return true
    try {
      localStorage.setItem(prefix + item.id, JSON.stringify(item))
      pending.current = undefined
      setStatus('saved')
      return true
    } catch {
      setStatus('error')
      return false
    }
  }, [prefix])
  useEffect(() => {
    if (status !== 'dirty') return
    const timer = window.setTimeout(save, 550)
    return () => window.clearTimeout(timer)
  }, [draft, status, save])
  useEffect(() => {
    const warn = (event: BeforeUnloadEvent) => {
      if (!save()) {
        event.preventDefault()
        event.returnValue = true
      }
    }
    window.addEventListener('beforeunload', warn)
    window.addEventListener('pagehide', save)
    return () => {
      window.removeEventListener('beforeunload', warn)
      window.removeEventListener('pagehide', save)
      save()
    }
  }, [save])
  const select = (next: Draft) => {
    if (!save()) return false
    setDraft(next)
    setStatus(next.updated ? 'saved' : 'empty')
    return true
  }
  const remove = (id: string) => {
    localStorage.removeItem(prefix + id)
    if (id === draft.id) {
      pending.current = undefined
      setDraft(blankDraft())
      setStatus('empty')
    }
  }
  return { draft, update, save, select, remove, status }
}
