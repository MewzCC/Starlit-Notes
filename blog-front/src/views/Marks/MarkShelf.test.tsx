import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { afterEach, it, expect, vi } from 'vitest'
import { marksAPI, type Mark } from '../../api/marks'
import { useReadingStore } from '../../stores/readingStore'
import MarkShelf from './MarkShelf'

const mark: Mark = {
  id: 'note-key',
  articleId: 'source',
  title: '海边的笔记',
  kind: 'note',
  noteText: '<b>我的草稿</b>',
  availability: 'available',
  revision: 1,
  updatedAt: '2026-12-01T00:00:00Z',
  color: '',
  anchor: null,
}
afterEach(() => {
  vi.restoreAllMocks()
  useReadingStore.getState().clear()
})
it('filters marks and carries the private target in memory without placing it in the route', async () => {
  vi.spyOn(marksAPI, 'list').mockResolvedValue({ items: [mark], nextCursor: '' })
  const navigate = vi.fn()
  const view = render(<MarkShelf island={false} onNavigate={navigate} />)
  await screen.findByText(mark.noteText)
  expect(view.container.querySelector('.markNote b')).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: '私人笔记' }))
  fireEvent.click(await screen.findByText('仅看本篇'))
  fireEvent.click(await screen.findByText('打开文章'))
  expect(marksAPI.list).toHaveBeenLastCalledWith({ articleId: 'source', kind: 'note' }, '', 20)
  expect(navigate).toHaveBeenCalledWith({ name: 'article', params: { id: 'source' } })
  expect(useReadingStore.getState().markTarget).toEqual({ articleId: 'source', id: mark.id })
})
it('allows a reader to edit a detached note without offering the source or jumping', async () => {
  vi.spyOn(marksAPI, 'list').mockResolvedValue({
    items: [{ ...mark, articleId: '', title: '', availability: 'deleted' }],
    nextCursor: '',
  })
  render(<MarkShelf island onNavigate={vi.fn()} />)
  await screen.findByText('原文已删除')
  expect(screen.queryByText('打开文章')).toBeNull()
  expect(screen.queryByText('仅看本篇')).toBeNull()
  expect(screen.getByText('编辑')).toBeTruthy()
  expect(screen.getByText('删除')).toBeTruthy()
})
it('drops late results from a previous filter', async () => {
  let finish!: () => void
  vi.spyOn(marksAPI, 'list').mockImplementation(({ kind }) =>
    kind
      ? Promise.resolve({ items: [], nextCursor: '' })
      : new Promise((resolve) => {
          finish = () => resolve({ items: [mark], nextCursor: '' })
        }),
  )
  render(<MarkShelf island onNavigate={vi.fn()} />)
  fireEvent.click(screen.getByRole('button', { name: '文字高亮' }))
  await screen.findByText('暂无文字高亮')
  finish()
  await waitFor(() => expect(screen.queryByText(mark.noteText)).toBeNull())
})
