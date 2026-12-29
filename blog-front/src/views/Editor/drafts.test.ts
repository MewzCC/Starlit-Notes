import { act, renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { blankDraft, prepareArticle, readDrafts, useDrafts } from './drafts'
import { formatSelection } from './formatSelection'

afterEach(() => {
  localStorage.clear()
  vi.useRealTimers()
  vi.restoreAllMocks()
})
describe('article editor', () => {
  it('saves after a pause, flushes on exit and keeps accounts separate', () => {
    vi.useFakeTimers()
    const editor = renderHook(() => useDrafts('writer:1:'))
    act(() => editor.result.current.update({ title: '山风', content: 'one' }))
    act(() => vi.advanceTimersByTime(600))
    expect(readDrafts('writer:1:')[0].content).toBe('one')
    act(() => editor.result.current.update({ content: 'two' }))
    editor.unmount()
    expect(readDrafts('writer:1:')[0].content).toBe('two')
    expect(readDrafts('writer:2:')).toHaveLength(0)
    const reopened = renderHook(() => useDrafts('writer:1:'))
    expect(reopened.result.current.draft.title).toBe('山风')
    reopened.unmount()
  })
  it('does not lose a pending draft on quota errors or recreate a deleted draft', () => {
    const { result, unmount } = renderHook(() => useDrafts('local:'))
    act(() => result.current.update({ title: '海边' }))
    vi.spyOn(Storage.prototype, 'setItem').mockImplementationOnce(() => {
      throw new Error('quota')
    })
    act(() => {
      expect(result.current.select(blankDraft())).toBe(false)
    })
    expect(result.current.status).toBe('error')
    expect(result.current.draft.title).toBe('海边')
    act(() => {
      result.current.save()
    })
    act(() => result.current.update({ content: 'still here' }))
    act(() => result.current.remove(result.current.draft.id))
    unmount()
    expect(readDrafts('local:')).toHaveLength(0)
  })
  it('normalizes the publish request without exposing draft metadata', () => {
    const d = {
      ...blankDraft(),
      title: '  写作 ',
      content: '## 海边\n\n**灯塔**',
      category: ' 随笔 ',
      tags: ['海', ' 海 ', ' '],
    }
    expect(prepareArticle(d)).toEqual({
      title: '写作',
      content: d.content,
      category: '随笔',
      summary: '海边 灯塔',
      cover: '',
      tags: ['海'],
    })
    for (const field of ['title', 'content', 'category'])
      expect(() => prepareArticle({ ...d, [field]: '  ' })).toThrow()
    expect(() => prepareArticle({ ...d, tags: [' '] })).toThrow()
    expect(prepareArticle({ ...d, summary: '自定义摘要' }).summary).toBe('自定义摘要')
  })
  it('applies markdown to selections and selects the link destination', () => {
    expect(formatSelection('bold', '去海边', 1, 3).content).toBe('去**海边**')
    expect(formatSelection('ol', '甲\n乙', 0, 3).content).toBe('1. 甲\n2. 乙')
    const link = formatSelection('link', '灯塔', 0, 2)
    expect(link.content.slice(link.start, link.end)).toBe('https://')
  })
})
