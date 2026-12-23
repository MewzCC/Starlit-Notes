import { create } from 'zustand'
import type { ArticleDetail } from '../types/api'

export type ReadingEntry = Pick<ArticleDetail, 'id' | 'title' | 'category' | 'isFavorited'>

type ReadingState = {
  owner: string | null
  entries: ReadingEntry[]
  remember: (owner: string | null, article: ReadingEntry) => void
  clear: () => void
}

// A short, in-memory list for this tab only. Never retain article bodies,
// guest history or one account's titles after changing accounts.
export const useReadingStore = create<ReadingState>((set) => ({
  owner: null,
  entries: [],
  remember: (account, { id, title, category, isFavorited }) => {
    const owner = import.meta.env.DEV && import.meta.env.MODE === 'demo' ? 'passenger' : account
    if (!owner) return
    set((previous) => ({
      owner,
      entries: [
        { id, title, category, isFavorited },
        ...(previous.owner === owner ? previous.entries.filter((entry) => entry.id !== id) : []),
      ].slice(0, 100),
    }))
  },
  clear: () => set({ owner: null, entries: [] }),
}))
