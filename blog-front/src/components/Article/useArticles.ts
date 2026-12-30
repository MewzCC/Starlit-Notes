import { useContext, useEffect, useState } from 'react'
import { getArticles } from '../../api/article'
import type { ArticleSummary } from '../../types/api'
import { JournalContext } from '../../views/Drive/journalState'
import { cachedHome, rememberHome } from '../../utils/homeFeed'

type Filters = Pick<Parameters<typeof getArticles>[0], 'category' | 'tag' | 'keyword'>
type Loaded = { articles: ArticleSummary[]; total: number; page: number }

// The journal unmounts old pages on a turn. Keep completed multi-page lists for
// Back, so a scroll offset beyond the first batch has real content to land on.
export function useArticles({ category, tag, keyword }: Filters = {}, pageSize = 12) {
  const journal = useContext(JournalContext)
  const memory = journal?.values
  const home = !journal && !category && !tag && !keyword && pageSize === 20
  const key = JSON.stringify(['articlePages', journal?.page, category, tag, keyword, pageSize])
  const [loaded, setLoaded] = useState<Loaded>(() =>
    journal?.backward && memory?.has(key)
      ? (memory.get(key) as Loaded)
      : { articles: home ? cachedHome() : [], total: 0, page: 0 },
  )
  const [page, setPage] = useState(loaded.page || 1)
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    if (page === loaded.page) return
    let cancelled = false
    const fetchPage = async () => {
      try {
        let current = page
        const batch: ArticleSummary[] = []
        for (;;) {
          const { data } = await getArticles(
            { category, tag, keyword, page: current, pageSize },
            true,
          )
          if (cancelled) return
          if (data.code !== 200) throw new Error(data.message)
          const { list, total: count } = data.data
          batch.push(...list)
          // Search sorts across all hits. Other lists are paginated on demand.
          if (!keyword || !list.length || batch.length >= count) {
            const articles = page === 1 ? batch : loaded.articles.concat(batch)
            if (home && page === 1) rememberHome(articles)
            const next = { articles, total: count, page }
            if (page > 1) memory?.set(key, next)
            else memory?.delete(key)
            setLoaded(next)
            return
          }
          current++
        }
      } catch {
        if (!cancelled) setFailed(true)
      }
    }
    void fetchPage()
    return () => {
      cancelled = true
    }
  }, [category, tag, keyword, pageSize, page, attempt, key, loaded, memory, home])

  return {
    articles: loaded.articles,
    total: loaded.total,
    pending: !failed && loaded.page !== page && !(page === 1 && loaded.articles.length),
    failed,
    retry: () => {
      setFailed(false)
      setAttempt((n) => n + 1)
    },
    next: () => setPage(loaded.page + 1),
  }
}
