import { render, screen } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import '@testing-library/jest-dom/vitest'
import CommentSection from './CommentSection'

it('renders persisted comment and reply reaction states returned by the server', () => {
  const actions = {
    onAddComment: vi.fn(),
    onLikeComment: vi.fn(),
    onDeleteComment: vi.fn(),
    onReportComment: vi.fn(),
  }
  const child = {
    id: 'reply',
    content: 'Reply',
    createdAt: '2026-12-31',
    user: { id: 'other', name: 'Other', avatar: '' },
    likes: 1,
    isLiked: true,
  }
  const comment = {
    ...child,
    id: 'root',
    content: 'Root',
    likes: 2,
    isReported: true,
    replies: [child],
  }
  const view = render(<CommentSection comments={[comment]} {...actions} />)
  expect(screen.getByRole('button', { name: '点赞评论，已有2赞' })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
  expect(screen.getByRole('button', { name: '点赞评论，已有1赞' })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
  expect(screen.getByRole('button', { name: /已举报$/ })).toBeDisabled()
  view.rerender(<CommentSection comments={[{ ...comment, isLiked: false }]} {...actions} />)
  expect(screen.getByRole('button', { name: '点赞评论，已有2赞' })).toHaveAttribute(
    'aria-pressed',
    'false',
  )
})
