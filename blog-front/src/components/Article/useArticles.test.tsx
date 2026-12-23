import { act, cleanup, renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { JournalContext } from '../../views/Drive/journalState'
import { getArticles } from '../../api/article'
import { useArticles } from './useArticles'

vi.mock('../../utils/request', async () => {
  const { default: axios } = await import('axios')
  const { demoAdapter } = await import('../../demo/adapter')
  return { default: axios.create({ adapter: demoAdapter }) }
})
vi.mock('../../api/article', { spy: true })

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

describe('island journal list state', () => {
  it('restores the loaded pages on Back and isolates filters, chapters and fresh visits', async () => {
    const values = new Map<string, unknown>()
    const enter = (
      backward: boolean,
      page: 'library' | 'experiments' = 'library',
      tag?: string,
    ) => {
      const wrapper = ({ children }: { children: ReactNode }) => (
        <JournalContext.Provider value={{ backward, values, page }}>
          {children}
        </JournalContext.Provider>
      )
      return renderHook(() => useArticles({ tag }, 2), { wrapper })
    }
    const list = enter(false)
    await waitFor(() => expect(list.result.current.articles).toHaveLength(2))
    act(() => list.result.current.next())
    await waitFor(() => expect(list.result.current.articles).toHaveLength(4))
    const firstFour = list.result.current.articles
    list.unmount()
    const other = enter(true, 'experiments')
    await waitFor(() => expect(other.result.current.articles).toHaveLength(2))
    const filtered = enter(true, 'library', 'Blender')
    await waitFor(() => expect(filtered.result.current.articles).toHaveLength(1))
    const back = enter(true)
    expect(back.result.current.articles).toEqual(firstFour)
    expect(back.result.current.pending).toBe(false)
    expect(getArticles).toHaveBeenCalledTimes(4)
    act(() => back.result.current.next())
    await waitFor(() => expect(back.result.current.articles).toHaveLength(6))
    back.unmount()
    const fresh = enter(false)
    await waitFor(() => expect(fresh.result.current.articles).toHaveLength(2))
  })

  it('keeps earlier pages on failure and retries the failed page only', async () => {
    const { result } = renderHook(() => useArticles({}, 2))
    await waitFor(() => expect(result.current.articles).toHaveLength(2))
    vi.mocked(getArticles).mockRejectedValueOnce(new Error('offline'))
    act(() => result.current.next())
    await waitFor(() => expect(result.current.failed).toBe(true))
    expect(result.current.articles).toHaveLength(2)
    act(() => result.current.retry())
    await waitFor(() => expect(result.current.articles).toHaveLength(4))
    expect(vi.mocked(getArticles).mock.calls.map(([params]) => params.page)).toEqual([1, 2, 2])
  })
})
