import { StrictMode } from 'react'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { getArticleComments, getArticleDetail } from '../../api/article'
import ArticlePage from './ArticlePage'

vi.mock('../../api/article', () => ({
  getArticleDetail: vi.fn(async (id: string) => ({
    data: {
      code: 200,
      data: { id, title: 'Article ' + id, content: 'Body', publishDate: '2026-01-01T00:00:00Z', views: 1, comments: 0, tags: [], author: { name: 'Author' } },
    },
  })),
  getArticleComments: vi.fn(async () => ({ data: { code: 200, data: [] } })),
  createArticleComment: vi.fn(async () => ({ data: { code: 200 } })),
}))

vi.mock('../../components/Article/CommentSection', () => ({
  default: ({ onAddComment }: { onAddComment: (text: string) => void }) => (
    <button onClick={() => onAddComment('hello')}>Add comment</button>
  ),
}))

it('counts one view per article navigation and none for comment updates', async () => {
  const page = (id: string) => <StrictMode><ArticlePage id={id} onNavigate={vi.fn()} /></StrictMode>
  const { rerender } = render(page('first'))
  await screen.findByText('Article first')
  expect(getArticleDetail).toHaveBeenCalledTimes(1)
  expect(getArticleComments).toHaveBeenCalledTimes(1)
  fireEvent.click(screen.getByText('Add comment'))
  await waitFor(() => expect(getArticleComments).toHaveBeenCalledTimes(2))
  expect(getArticleDetail).toHaveBeenCalledTimes(1)
  rerender(page('second'))
  await screen.findByText('Article second')
  expect(getArticleDetail).toHaveBeenCalledTimes(2)
})
