import { create } from 'zustand'
import type { ArticleDetail } from '../types/api'

export type ReadingEntry = Pick<ArticleDetail, 'id' | 'title' | 'category' | 'isFavorited'> & {
  cover?: string
  progress?: number
}

type ReadingState = {
  owner: string | null
  entries: ReadingEntry[]
  remember: (owner: string | null, article: ReadingEntry) => void
  updateProgress: (id: string, progress: number) => void
  clear: () => void
}

// A short, in-memory list for this tab only. Never retain article bodies,
// guest history or one account's titles after changing accounts.
export const useReadingStore = create<ReadingState>((set) => ({
  owner: null,
  entries: [],
  remember: (account, { id, title, category, isFavorited, cover }) => {
    const owner = import.meta.env.DEV && import.meta.env.MODE === 'demo' ? 'passenger' : account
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
          progress:
            previous.owner === owner
              ? previous.entries.find((e) => e.id === id)?.progress
              : undefined,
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
  clear: () => set({ owner: null, entries: [] }),
}))
