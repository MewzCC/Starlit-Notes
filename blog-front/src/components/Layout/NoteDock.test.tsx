import { render, screen, fireEvent } from '@testing-library/react'
import { it, expect, vi, afterEach } from 'vitest'
import NoteDock from './NoteDock'
afterEach(() => {
  vi.restoreAllMocks()
})
it('switches tracks before starting playback and only pauses on close', () => {
  const tracks: string[] = []
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(function (
    this: HTMLMediaElement,
  ) {
    tracks.push(this.src)
    return Promise.resolve()
  })
  const pause = vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {})
  render(<NoteDock hidden={false} onNavigate={vi.fn()} />)
  const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }))
  expect(tracks).toEqual([])
  press('随身听')
  press('播放')
  press('下一首')
  press('最小化')
  expect(tracks[0]).toContain('song0.mp3')
  expect(tracks[1]).toContain('song1.mp3')
  expect(pause).not.toHaveBeenCalled()
  press('随身听')
  press('关闭并暂停')
  expect(pause).toHaveBeenCalledOnce()
})
