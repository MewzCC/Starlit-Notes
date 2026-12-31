import { create } from 'zustand'
import { useUserStore } from './userStore'
import type { Anchor } from '../api/reading'
import type { ArticleDetail } from '../types/api'

export type ReadingEntry = Pick<ArticleDetail, 'id' | 'title' | 'category' | 'isFavorited'> & {
  folderIds?: string[]
  savedAt?: string
  anchor?: Anchor | null
  cover?: string
  progress?: number
}

type ReadingState = {
  sessionId: number
  owner: string | null
  entries: ReadingEntry[]
  remember: (owner: string | null, article: ReadingEntry) => void
  updateProgress: (id: string, progress: number) => void
  remove: (id?: string) => void
  markTarget?: { articleId: string; id: string }
  marksReturn?: { filter: import('../api/marks').MarkFilter; count: number; top: number }
  shelfReturn?: { tab: string; count: number; top: number; folder?: string; day?: string }
  resume: string | null
  clear: () => void
}

// A short, in-memory list for this tab only. Never retain article bodies,
// guest history or one account's titles after changing accounts.
export const useReadingStore = create<ReadingState>((set) => ({
  sessionId: 0,
  resume: null,
  owner: null,
  entries: [],
  remember: (account, { id, title, category, isFavorited, cover, anchor, progress }) => {
    const owner =
      account ?? (import.meta.env.DEV && import.meta.env.MODE === 'demo' ? 'passenger' : null)
    if (!owner) return
    set((previous) => ({
      owner,
      entries: [
        {
          id,
          title,
          category,
          isFavorited,
          cover,
          anchor,
          progress:
            progress ??
            (previous.owner === owner
              ? previous.entries.find((e) => e.id === id)?.progress
              : undefined),
        },
        ...(previous.owner === owner ? previous.entries.filter((entry) => entry.id !== id) : []),
      ].slice(0, 100),
    }))
  },
  updateProgress: (id, progress) =>
    set((s) =>
      s.entries[0]?.id === id && s.entries[0].progress !== progress
        ? { entries: [{ ...s.entries[0], progress }, ...s.entries.slice(1)] }
        : s,
    ),
  remove: (id) => set((s) => ({ entries: id ? s.entries.filter((e) => e.id !== id) : [] })),
  clear: () =>
    set({
      owner: null,
      entries: [],
      resume: null,
      shelfReturn: undefined,
      markTarget: undefined,
      marksReturn: undefined,
    }),
}))

useUserStore.subscribe((next, prev) => {
  if (next.token !== prev.token || next.userInfo?.id !== prev.userInfo?.id) {
    useReadingStore.getState().clear()
    // A fresh login to the same account must also dispose editors and in-flight views.
    useReadingStore.setState((s) => ({ sessionId: s.sessionId + 1 }))
  }
})
