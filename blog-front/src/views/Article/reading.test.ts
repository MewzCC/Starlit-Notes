import { afterEach, expect, it, vi } from 'vitest'
import { resolveBlock, readingLayout } from './readingAnchor'
import {
  discardPending,
  reconcile,
  syncPosition,
  retryDetached,
  unsyncedIds,
  waitForSaves,
} from './readingSync'
import { trackReading } from './trackReading'
import { readingAPI, type ArticleState, type Anchor, type Position } from '../../api/reading'
import { useUserStore } from '../../stores/userStore'

const anchor: Anchor = {
  schemaVersion: 1,
  contentVersion: '1',
  blockIndex: 1,
  blockHash: 'b',
  prevHash: 'a',
  nextHash: 'c',
  offsetRatio: 0.3,
  sourceLine: 2,
}
const state: ArticleState = { mode: 'enabled', epoch: 3, later: false, progress: null }
const pos: Position = {
  anchor,
  percent: 42,
  revision: 1,
  lastWriteId: 'write',
  lastReadAt: '2026-12-31T00:00:00Z',
}
afterEach(() => {
  vi.restoreAllMocks()
  vi.useRealTimers()
  discardPending()
})

it('follows edited paragraphs using context and declines ambiguous matches', () => {
  expect(resolveBlock(['d', 'a', 'b', 'c', 'b'], '2', anchor)).toBe(2)
  expect(resolveBlock(['a', 'b', 'c', 'a', 'b', 'c'], '2', anchor)).toBe(-1)
  expect(resolveBlock(['d', 'c'], '2', anchor)).toBe(-1)
})
it('serializes overlapping writes and keeps the latest backward scroll', async () => {
  let finish!: (p: Position) => void
  const wait = new Promise<Position>((resolve) => {
    finish = resolve
  })
  const save = vi
    .spyOn(readingAPI, 'save')
    .mockReturnValueOnce(wait)
    .mockResolvedValue({ ...pos, revision: 2 })
  const send = (percent: number) =>
    syncPosition('one', state, { percent, anchor, visitOnly: false })
  const writes = [send(42), send(66), send(27)]
  expect(save).toHaveBeenCalledTimes(1)
  finish(pos)
  await Promise.all(writes)
  expect(save).toHaveBeenCalledTimes(2)
  expect(save.mock.calls[1][1]).toMatchObject({ baseRevision: 1, percent: 27 })
})
it('reconciles an uncertain write after reconnect and drops it after a clear', async () => {
  const save = vi.spyOn(readingAPI, 'save').mockRejectedValue(new Error('offline'))
  await expect(
    syncPosition('one', state, { percent: 60, anchor, visitOnly: false }),
  ).rejects.toThrow()
  expect(reconcile('one', state)).toBe('retry')
  await expect(syncPosition('one', state)).rejects.toThrow()
  expect(save.mock.calls[1][1].writeId).toBe(save.mock.calls[0][1].writeId)
  expect(reconcile('one', { ...state, progress: pos })).toBe('conflict')
  expect(reconcile('one', { ...state, epoch: 4 })).toBeUndefined()
  expect(reconcile('one', state)).toBeUndefined()
})
it('waits for sustained foreground reading and never overwrites completed progress on reopen', async () => {
  vi.useFakeTimers()
  vi.spyOn(readingAPI, 'state').mockResolvedValue({ ...state, progress: { ...pos, percent: 100 } })
  const save = vi.spyOn(readingAPI, 'save').mockResolvedValue(pos)
  const layout = readingLayout(document.createElement('div'), 'Title', 'text')
  layout.measure = () => ({ visible: true, atEnd: false, fraction: 0 })
  const ctrl = trackReading(
    layout,
    document.createElement('div'),
    'owner',
    { id: 'one', isFavorited: false, title: 'Title' },
    false,
    vi.fn(),
  )
  try {
    await vi.advanceTimersByTimeAsync(4900)
    expect(save).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(600)
    expect(save.mock.calls[0][1]).toMatchObject({ visitOnly: true, baseRevision: 1 })
    useUserStore.setState({ token: 'next-account' })
    window.dispatchEvent(new Event('wheel'))
    await vi.advanceTimersByTimeAsync(8000)
    expect(save).toHaveBeenCalledTimes(1)
  } finally {
    ctrl.close()
    useUserStore.getState().logout()
  }
})

it('waits for a detached retry before refreshing history, including the version check', async () => {
  const save = vi
    .spyOn(readingAPI, 'save')
    .mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValue(pos)
  await expect(
    syncPosition('one', state, { anchor, percent: 42, visitOnly: false }),
  ).rejects.toThrow()
  let reply!: (s: ArticleState) => void
  const read = vi.spyOn(readingAPI, 'state').mockReturnValue(
    new Promise((resolve) => {
      reply = resolve
    }),
  )
  retryDetached()
  retryDetached()
  expect(read).toHaveBeenCalledTimes(1)
  const ready = vi.fn()
  const waiting = waitForSaves().then(ready)
  await new Promise((resolve) => setTimeout(resolve, 0))
  expect(ready).not.toHaveBeenCalled()
  reply(state)
  await waiting
  expect(save.mock.calls[1][1].writeId).toBe(save.mock.calls[0][1].writeId)
  expect(unsyncedIds()).toEqual([])
})
it('drops passive visits after a newer write without offering to overwrite a device', async () => {
  vi.spyOn(readingAPI, 'save').mockRejectedValue(new Error('offline'))
  await expect(
    syncPosition('one', state, { anchor, percent: 42, visitOnly: true }),
  ).rejects.toThrow()
  expect(reconcile('one', { ...state, progress: pos })).toBeUndefined()
  expect(unsyncedIds()).toEqual([])
})
it('keeps a failed position visible until the retry is acknowledged', async () => {
  vi.useFakeTimers()
  vi.spyOn(readingAPI, 'state').mockResolvedValue(state)
  let acknowledge!: (p: Position) => void
  const save = vi
    .spyOn(readingAPI, 'save')
    .mockRejectedValueOnce(new Error('offline'))
    .mockImplementationOnce(
      () =>
        new Promise((r) => {
          acknowledge = r
        }),
    )
  const layout = readingLayout(document.createElement('div'), 'Title', 'text')
  layout.measure = () => ({ visible: true, atEnd: false, fraction: 0.42 })
  const report = vi.fn()
  const ctrl = trackReading(
    layout,
    document.createElement('div'),
    'reader',
    { id: 'retry', title: 'Retry', isFavorited: false },
    false,
    report,
  )
  try {
    await vi.advanceTimersByTimeAsync(5200)
    expect(report.mock.lastCall?.[0].problem).toBe('save')
    await ctrl.refresh()
    expect(report.mock.lastCall?.[0].problem).toBe('retrying')
    expect(save.mock.calls[1][1].writeId).toBe(save.mock.calls[0][1].writeId)
    acknowledge(pos)
    await vi.advanceTimersByTimeAsync(0)
    expect(report.mock.lastCall?.[0].problem).toBeUndefined()
  } finally {
    ctrl.close()
  }
})

it('waits for new input after another device clears history, even across midnight', async () => {
  vi.useFakeTimers()
  vi.setSystemTime(new Date('2026-12-31T15:59:51Z'))
  const read = vi.spyOn(readingAPI, 'state').mockResolvedValue(state)
  const save = vi.spyOn(readingAPI, 'save').mockResolvedValue(pos)
  const layout = readingLayout(document.createElement('div'), 'Title', 'text')
  layout.measure = () => ({ visible: true, atEnd: true, fraction: 1 })
  const ctrl = trackReading(
    layout,
    document.createElement('div'),
    'reader',
    { id: 'day', title: 'Day', isFavorited: false },
    false,
    vi.fn(),
  )
  try {
    await vi.advanceTimersByTimeAsync(5500)
    expect(save).toHaveBeenCalledTimes(1)
    expect(save.mock.calls[0][1].percent).toBe(100)
    read.mockResolvedValue({ ...state, epoch: 4 })
    await ctrl.refresh()
    await vi.advanceTimersByTimeAsync(10000)
    expect(save).toHaveBeenCalledTimes(1)
    window.dispatchEvent(new Event('wheel'))
    layout.viewport.scrollTop = 15
    window.dispatchEvent(new Event('scroll'))
    await vi.advanceTimersByTimeAsync(5500)
    expect(save.mock.calls[1][1].epoch).toEqual(4)
  } finally {
    ctrl.close()
  }
})

it('does not count time spent editing a note as active reading', async () => {
  vi.useFakeTimers()
  vi.spyOn(readingAPI, 'state').mockResolvedValue(state)
  const save = vi.spyOn(readingAPI, 'save').mockResolvedValue(pos)
  const layout = readingLayout(document.createElement('div'), 'Title', 'text')
  layout.measure = () => ({ visible: true, atEnd: false, fraction: 0 })
  const ctrl = trackReading(
    layout,
    document.createElement('div'),
    'reader',
    { id: 'dialog', title: 'Dialog', isFavorited: false },
    false,
    vi.fn(),
  )
  const dialog = document.createElement('div')
  try {
    await vi.advanceTimersByTimeAsync(2500)
    document.body.append(dialog)
    dialog.setAttribute('data-site-dialog', '')
    await vi.advanceTimersByTimeAsync(6500)
    dialog.remove()
    await vi.advanceTimersByTimeAsync(4200)
    expect(save).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(1400)
    expect(save).toHaveBeenCalledTimes(1)
  } finally {
    dialog.remove()
    ctrl.close()
  }
})
