import { cleanup, fireEvent, render, screen, within, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import App from './App'
import type { Route } from './types/route'
import { useSettingsStore } from './stores/settingsStore'
import { travelStops } from './views/Drive/island'
import { chapterFor, chapterOrder, chapters, stationCard } from './views/Drive/chapters'
import { routeToUrl, urlToRoute } from './utils/routing'

vi.mock('./components/VideoBackground/VideoBackground', () => ({ default: () => null }))
vi.mock('./components/Effects/SakuraEffect', () => ({ default: () => null }))
vi.mock('./components/Effects/CustomCursor', () => ({ default: () => null }))
vi.mock('./api/site', () => ({
  getSiteSettings: vi.fn().mockResolvedValue({ data: { code: 500 } }),
}))
vi.mock('./views/Home/HomePage', () => ({
  default: ({ reading }: { reading: boolean }) => (
    <canvas aria-label="海岛驾驶" data-paused={reading} className="drift__canvas" tabIndex={0} />
  ),
}))
vi.mock('./views/Home/ClassicHome', () => ({ default: () => <div>经典博客首页</div> }))
vi.mock('./views/Drive/ShelfPage', () => ({
  default: ({ onNavigate }: { onNavigate: (route: Route) => void }) => (
    <button onClick={() => onNavigate({ name: 'article', params: { id: 'abc' } })}>试读</button>
  ),
}))
vi.mock('./views/Article/ArticlePage', () => ({
  default: ({ id }: { id: string }) => (
    <article>
      正文 {id} <a href="/?page=about">拜访灯塔</a>
    </article>
  ),
}))
vi.mock('./views/About/AboutPage', () => ({ default: () => <div>护照</div> }))

afterEach(() => {
  cleanup()
  window.history.replaceState(null, '', '/')
  useSettingsStore.setState({ presentation: 'island', theme: 'light', enableGuestbook: true })
})

describe('island journal and classic presentation', () => {
  it('maps every stop to a distinct chapter with a round-trippable address', () => {
    expect(new Set(chapterOrder)).toEqual(new Set(travelStops.map((s) => s.id)))
    expect(new Set(chapterOrder.map((id) => stationCard[id].action)).size).toBe(9)
    for (const station of travelStops) {
      const route = chapters[station.id]
      expect(chapterFor(route)).toBe(station.id)
      expect(urlToRoute(routeToUrl(route))).toEqual(route)
    }
  })
  it('keeps the island mounted, routes links inside the journal and restores the previous page', async () => {
    const length = window.history.length
    const { container } = render(<App />)
    const canvas = await screen.findByLabelText('海岛驾驶')
    fireEvent.click(screen.getByRole('button', { name: '文章' }))
    const book = await screen.findByRole('dialog')
    expect(canvas.dataset.paused).toBe('true')
    expect(canvas.parentElement!.inert).toBe(true)
    fireEvent.click(await within(book).findByText('试读'))
    fireEvent.click(await within(book).findByText('拜访灯塔'))
    expect(await within(book).findByText('护照')).toBeTruthy()
    expect(book.dataset.station).toBe('about')
    fireEvent.click(within(book).getByRole('button', { name: '返回' }))
    expect(await within(book).findByText('正文 abc')).toBeTruthy()
    fireEvent.click(within(book).getByRole('button', { name: '返回' }))
    expect(await within(book).findByText('试读')).toBeTruthy()
    expect(window.location.search).toBe('')
    expect(window.history.length).toBe(length)
    expect(container.querySelector('canvas')).toBe(canvas)
    fireEvent.keyDown(document, { key: 'Escape' })
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(canvas.dataset.paused).toBe('false')
    expect(canvas.parentElement!.inert).toBe(false)
  })
  it('switches presentations independently of daylight and starts classic navigation at home', async () => {
    window.history.replaceState(null, '', '/?page=article&id=abc')
    useSettingsStore.setState({ theme: 'light', presentation: 'island' })
    render(<App />)
    const book = await screen.findByRole('dialog')
    await within(book).findByText('正文 abc')
    fireEvent.click(within(book).getByRole('button', { name: /进入经典博客/ }))
    expect(await screen.findByText('经典博客首页')).toBeTruthy()
    expect(screen.queryByLabelText('海岛驾驶')).toBeNull()
    expect(window.location.search).toBe('')
    expect(useSettingsStore.getState().theme).toBe('light')
    expect(JSON.parse(localStorage.getItem('settings-storage')!).state.presentation).toBe('classic')
    fireEvent.click(screen.getByRole('button', { name: '关于' }))
    expect(await screen.findByText('护照')).toBeTruthy()
    expect(window.location.search).toBe('?page=about')
    expect(screen.queryByRole('dialog')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: /进入海岛模式/ }))
    expect(await screen.findByLabelText('海岛驾驶')).toBeTruthy()
    expect(window.location.search).toBe('')
  })
  it('restores the saved presentation across tabs and back/forward cache restores', async () => {
    render(<App />)
    await screen.findByLabelText('海岛驾驶')
    const key = 'settings-storage'
    const save = (presentation: string) => {
      const newValue = JSON.stringify({ state: { presentation }, version: 0 })
      localStorage.setItem(key, newValue)
      return newValue
    }
    fireEvent(window, new StorageEvent('storage', { key, newValue: save('classic') }))
    expect(await screen.findByText('经典博客首页')).toBeTruthy()
    useSettingsStore.getState().setTheme('dark')
    expect(JSON.parse(localStorage.getItem(key)!).state.presentation).toBe('classic')
    save('island')
    fireEvent(window, new PageTransitionEvent('pageshow', { persisted: true }))
    expect(await screen.findByLabelText('海岛驾驶')).toBeTruthy()
  })
  it('omits disabled guestbook controls from both menus', async () => {
    useSettingsStore.setState({ enableGuestbook: false })
    render(<App />)
    await screen.findByLabelText('海岛驾驶')
    expect(screen.queryByRole('button', { name: '留言板' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: '关于' }))
    const book = await screen.findByRole('dialog')
    expect(within(book).queryByRole('button', { name: '留言板' })).toBeNull()
  })
})
