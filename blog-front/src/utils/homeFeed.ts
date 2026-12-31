import type { ArticleSummary } from '../types/api'

type Card = Pick<
  ArticleSummary,
  'id' | 'title' | 'cover' | 'summary' | 'category' | 'publishDate' | 'likes'
> & { authorName: string }

// Only the unfiltered public feed is shared. Never persist it across sessions.
let snapshot: { at: number; articles: ArticleSummary[] } | undefined
const seed = document.getElementById('home-feed')
if (seed) {
  try {
    const cards: Card[] = JSON.parse(seed.textContent || '[]')
    rememberHome(
      cards.map(({ authorName, ...card }) => ({
        ...card,
        author: { name: authorName, id: '', avatar: '' },
        tags: [],
        views: 0,
        comments: 0,
      })),
    )
  } catch {
    // Version mismatch during deployment: fall through to the ordinary API.
  }
  seed.remove()
}

export function rememberHome(articles: ArticleSummary[]) {
  snapshot = {
    at: Date.now(),
    articles: articles.map(({ isLiked: _liked, isFavorited: _favorited, ...a }) => a),
  }
}

export function cachedHome() {
  return snapshot && Date.now() - snapshot.at < 30_000 ? snapshot.articles : []
}
