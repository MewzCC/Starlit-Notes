import { render, screen, waitFor } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'
import UserPage from './UserPage'
import { getArticles } from '../../api/article'
import { useReadingStore } from '../../stores/readingStore'
import { useUserStore } from '../../stores/userStore'
import { useSettingsStore } from '../../stores/settingsStore'

vi.mock('../../api/article', () => ({ getArticles: vi.fn() }))
beforeEach(() => {
  useReadingStore.getState().clear()
  useUserStore.setState({ userInfo: { id: 'reader', name: 'Reader', avatar: '' }, token: 'token' })
  useSettingsStore.setState({ presentation: 'classic' })
  vi.mocked(getArticles).mockResolvedValue({
    data: {
      code: 200,
      message: 'ok',
      data: {
        list: [
          { id: 'saved', title: 'Saved on server', category: 'test', cover: '', isFavorited: true },
        ],
        total: 1,
      },
    },
  } as Awaited<ReturnType<typeof getArticles>>)
})
it('reloads favorites from the server with an empty local reading history', async () => {
  const page = render(<UserPage tab="favorites" onNavigate={vi.fn()} />)
  await screen.findByText('Saved on server')
  expect(getArticles).toHaveBeenCalledWith({ favorited: true, page: 1, pageSize: 100 }, true)
  page.unmount()
  render(<UserPage tab="favorites" onNavigate={vi.fn()} />)
  await screen.findByText('Saved on server')
  await waitFor(() => expect(getArticles).toHaveBeenCalledTimes(2))
})
