import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { fetchNotifications, type Notice } from '../../api/notifications'
import { createArticleComment } from '../../api/article'
import NotificationCenter from './NotificationCenter'
import { useInbox } from './useInbox'

vi.mock('../../api/notifications', () => ({ fetchNotifications: vi.fn() }))
vi.mock('../../api/article', () => ({ createArticleComment: vi.fn() }))
const row: Notice = {
  id: '1',
  kind: 'reply',
  articleId: 'post',
  commentId: 'child',
  parentId: 'root',
  actor: '阿远',
  avatar: '',
  content: '回复内容',
  quote: '之前的评论',
  unread: true,
  title: '文章',
  cover: '',
  createdAt: '2026-12-25',
}
function setup() {
  const read = vi.fn().mockResolvedValue(true)
  const onNavigate = vi.fn()
  function Center() {
    const state = useInbox()
    return <NotificationCenter inbox={{ ...state, read, count: 1 }} onNavigate={onNavigate} />
  }
  render(<Center />)
  return { inbox: { read }, onNavigate }
}

it('keeps a failed reply and addresses the actual author within the thread', async () => {
  vi.mocked(fetchNotifications).mockResolvedValueOnce({ items: [row], more: false })
  vi.mocked(createArticleComment).mockRejectedValueOnce(new Error('offline'))
  const { inbox, onNavigate } = setup()
  const textarea = await screen.findByRole('textbox')
  expect(inbox.read).not.toHaveBeenCalled()
  fireEvent.change(textarea, { target: { value: '测试' } })
  fireEvent.click(screen.getByText('发送回复'))
  await screen.findByText('回复失败，已保留输入，请重试')
  expect((textarea as HTMLTextAreaElement).value).toBe('测试')
  expect(createArticleComment).toHaveBeenCalledWith('post', {
    parentId: 'root',
    replyToId: 'child',
    content: '@阿远 测试',
  })
  fireEvent.click(screen.getByText('查看文章'))
  expect(onNavigate).toHaveBeenCalledWith({ name: 'article', params: { id: 'post' } })
})

it('retries the feed, paginates by cursor and refreshes after marking all read', async () => {
  vi.mocked(fetchNotifications)
    .mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValueOnce({ items: [row], more: true })
    .mockResolvedValueOnce({ items: [], more: false })
    .mockResolvedValueOnce({ items: [], more: false })
  const { inbox } = setup()
  fireEvent.click(await screen.findByText('加载失败，点击重试'))
  fireEvent.click(await screen.findByText('加载更多'))
  await waitFor(() => expect(fetchNotifications).toHaveBeenCalledWith('all', false, '1'))
  fireEvent.click(screen.getByText('全部已读'))
  await screen.findByText('暂无消息')
  expect(inbox.read).toHaveBeenCalledWith()
  expect(screen.queryByText('管理')).toBeNull()
})
