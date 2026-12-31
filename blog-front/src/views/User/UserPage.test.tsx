import { act, render, screen, waitFor, fireEvent } from '@testing-library/react'
import { beforeEach, afterEach, expect, it, vi } from 'vitest'
import UserPage from './UserPage'
import { readingAPI } from '../../api/reading'
import { useReadingStore } from '../../stores/readingStore'
import { useUserStore } from '../../stores/userStore'
import { useSettingsStore } from '../../stores/settingsStore'

const item = {
  id: 'saved',
  title: 'Saved on server',
  category: 'test',
  cover: '',
  isFavorited: true,
  folderIds: ['abc'],
  progress: 46,
}
beforeEach(() => {
  useReadingStore.getState().clear()
  useUserStore.setState({ userInfo: { id: 'reader', name: 'Reader', avatar: '' }, token: 'token' })
  useSettingsStore.setState({ presentation: 'classic' })
  vi.spyOn(readingAPI, 'folders').mockResolvedValue({
    items: [{ id: 'abc', name: '游记', count: 1 }],
    total: 1,
    ungrouped: 0,
  })
  vi.spyOn(readingAPI, 'favorites').mockImplementation(async (folder) => ({
    items: folder === 'ungrouped' ? [] : [item],
    nextCursor: '',
  }))
})
afterEach(() => vi.restoreAllMocks())
it('loads remote favorites with current progress, filters them and restores the selected folder on return', async () => {
  const page = render(<UserPage tab="favorites" onNavigate={vi.fn()} />)
  await screen.findByText('Saved on server')
  expect(screen.getByText('已读 46%')).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: /未分组/ }))
  await screen.findByText('这个分组还没有文章')
  fireEvent.click(screen.getByRole('button', { name: /游记/ }))
  fireEvent.click(await screen.findByText('Saved on server'))
  page.unmount()
  render(<UserPage tab="favorites" onNavigate={vi.fn()} />)
  await screen.findByText('Saved on server')
  expect(readingAPI.favorites).toHaveBeenLastCalledWith('abc', '')
})
it('opens a leap day in the island calendar, changes months and fetches only the selected day', async () => {
  useSettingsStore.setState({ presentation: 'island' })
  useReadingStore.setState({
    shelfReturn: { tab: 'calendar', count: 1, top: 0, day: '2024-02-29' },
  })
  vi.spyOn(readingAPI, 'calendar').mockImplementation(async (m) => ({
    today: '2024-03-02',
    days: [{ date: m === '2024-02' ? '2024-02-29' : '2024-03-01', count: 1 }],
  }))
  vi.spyOn(readingAPI, 'day').mockResolvedValue({ items: [item], nextCursor: '' })
  render(<UserPage tab="calendar" onNavigate={vi.fn()} />)
  await screen.findByRole('button', { name: /2024-02-29/ })
  expect(readingAPI.day).toHaveBeenCalledWith('2024-02-29', '')
  fireEvent.click(screen.getByRole('button', { name: '下个月' }))
  await waitFor(() => expect(readingAPI.day).toHaveBeenLastCalledWith('2024-03-01', ''))
  expect(readingAPI.day).toHaveBeenCalledTimes(2)
  fireEvent.click(screen.getByRole('button', { name: '今天' }))
  await waitFor(() => expect(readingAPI.day).toHaveBeenLastCalledWith('2024-03-02', ''))
})

it('refreshes a same-owner shelf on a new session and ignores late responses', async () => {
  let respond!: (value: { items: (typeof item)[]; nextCursor: string }) => void
  vi.mocked(readingAPI.favorites)
    .mockImplementationOnce(
      () =>
        new Promise((r) => {
          respond = r
        }),
    )
    .mockResolvedValueOnce({ items: [], nextCursor: '' })
  render(<UserPage tab="favorites" onNavigate={vi.fn()} />)
  await waitFor(() => expect(readingAPI.favorites).toHaveBeenCalledTimes(1))
  act(() => useUserStore.setState({ token: 'fresh-session' }))
  await screen.findByText('还没有收藏的文章')
  await act(async () => respond({ items: [item], nextCursor: '' }))
  expect(screen.queryByText(item.title)).toBeNull()
})
it('keeps a destructive confirmation on screen until the reader answers after reconnect', async ({
  onTestFinished,
}) => {
  if (!HTMLDialogElement.prototype.showModal) {
    Object.defineProperty(HTMLDialogElement.prototype, 'showModal', {
      configurable: true,
      value(this: HTMLDialogElement) {
        this.open = true
      },
    })
    onTestFinished(() => {
      Reflect.deleteProperty(HTMLDialogElement.prototype, 'showModal')
    })
  }
  vi.spyOn(readingAPI, 'settings').mockResolvedValue({ mode: 'enabled', epoch: 1 })
  vi.spyOn(readingAPI, 'list').mockResolvedValue({ items: [item], nextCursor: '' })
  render(<UserPage tab="history" onNavigate={vi.fn()} />)
  fireEvent.click(await screen.findByText('记录设置'))
  fireEvent.click(screen.getByText('暂停记录'))
  act(() => window.dispatchEvent(new Event('online')))
  expect(screen.getByRole('alertdialog')).toBeTruthy()
  expect(readingAPI.settings).toHaveBeenCalledTimes(1)
  fireEvent.click(screen.getByText('取消'))
  await waitFor(() => expect(readingAPI.settings).toHaveBeenCalledTimes(2))
})
