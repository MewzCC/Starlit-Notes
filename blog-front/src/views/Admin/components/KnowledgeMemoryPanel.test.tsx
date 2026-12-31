import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { loadKnowledgeMemory, type KnowledgeMemory } from '../../../api/knowledge'
import KnowledgeMemoryPanel from './KnowledgeMemoryPanel'

vi.mock('../../../api/knowledge', () => ({ loadKnowledgeMemory: vi.fn() }))
const sample: KnowledgeMemory = {
  sampled: '2026-12-30T08:00:00Z',
  cacheBytes: 524288,
  limitBytes: 1048576,
  fullBytes: 2097152,
  directoryBytes: 1024,
  cachedDocs: 1,
  coldDocs: 2,
  heapBytes: 4194304,
  runtimeBytes: 8388608,
  bodyReads: 3,
}
afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})
it('retains the last memory sample after a failed refresh and pauses while hidden', async () => {
  vi.useFakeTimers()
  const get = vi.mocked(loadKnowledgeMemory)
  get
    .mockRejectedValueOnce(new Error('临时错误'))
    .mockResolvedValue({ ...sample, rssBytes: 16777216 })
  const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(false)
  const { unmount } = render(<KnowledgeMemoryPanel initial={sample} adjust={vi.fn()} />)
  expect(screen.getByText('Go 运行时内存')).toBeTruthy()
  await act(() => vi.advanceTimersByTimeAsync(30000))
  expect(screen.getByRole('alert').textContent).toContain('临时错误')
  expect(screen.getByText('50%')).toBeTruthy()
  hidden.mockReturnValue(true)
  await act(() => vi.advanceTimersByTimeAsync(30000))
  expect(get).toHaveBeenCalledTimes(1)
  hidden.mockReturnValue(false)
  await act(async () => {
    fireEvent(document, new Event('visibilitychange'))
  })
  expect(screen.queryByRole('alert')).toBeNull()
  expect(screen.getByText('16 MiB')).toBeTruthy()
  unmount()
  await act(() => vi.advanceTimersByTimeAsync(30000))
  expect(get).toHaveBeenCalledTimes(2)
})
