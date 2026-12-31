import type { Mark, MarkDraft } from '../api/marks'
import type { Position, ReadingSettings, ProgressWrite } from '../api/reading'
import type { ArticleDetail } from '../types/api'
import { useUserStore } from '../stores/userStore'

function makeShelf() {
  return {
    settings: { mode: 'unset', epoch: 0 } as ReadingSettings,
    marks: new Map<string, Mark>(),
    dates: new Map<string, Map<string, string>>(),
    favorites: new Map<string, string>(),
    folders: new Map<string, { name: string; ids: Set<string> }>(),
    positions: new Map<string, Position>(),
    later: new Map<string, string>(),
  }
}
const shelves = new Map<string, ReturnType<typeof makeShelf>>()
function currentShelf() {
  const owner = useUserStore.getState().userInfo?.id ?? 'passenger'
  if (!shelves.has(owner)) shelves.set(owner, makeShelf())
  return shelves.get(owner)!
}
export function demoFavorite(article: ArticleDetail, add: boolean) {
  const { favorites, folders } = currentShelf()
  if (add !== favorites.has(article.id)) article.favorites += add ? 1 : -1
  if (add) favorites.set(article.id, new Date().toISOString())
  else {
    favorites.delete(article.id)
    for (const g of folders.values()) g.ids.delete(article.id)
  }
}
export function demoArticle(article: ArticleDetail) {
  return { ...article, isFavorited: currentShelf().favorites.has(article.id) }
}
export function demoShelf(
  path: string,
  method: string,
  raw: string | undefined,
  params: Record<string, unknown>,
  articles: ArticleDetail[],
) {
  const { settings, positions, later, dates, folders, favorites, marks } = currentShelf()
  const [, , area, id, op, articleId] = path.split('/').map(decodeURIComponent)
  const input = raw ? JSON.parse(raw) : {}
  const now = new Date().toISOString()
  const today = new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10)
  const visible = new Set(articles.map((a) => a.id))
  const groups = (key: string) => [...folders].filter(([, g]) => g.ids.has(key)).map(([fid]) => fid)

  if (area === 'marks') {
    if (method === 'get') {
      const cursor = Number(params.cursor) || 0,
        limit = Number(params.limit) || 20
      const rows = [...marks.values()]
        .flatMap((m) => {
          if ((params.id && m.id !== params.id) || (params.kind && m.kind !== params.kind))
            return []
          const a = articles.find((a) => a.id === m.articleId)
          if (params.articleId && a?.id !== params.articleId) return []
          if (a) return [{ ...m, title: a.title }]
          return m.kind === 'note'
            ? [
                {
                  ...m,
                  articleId: '',
                  title: '',
                  anchor: null,
                  availability: m.articleId ? ('hidden' as const) : ('deleted' as const),
                },
              ]
            : []
        })
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt) || b.id.localeCompare(a.id))
      return {
        items: rows.slice(cursor, cursor + limit),
        nextCursor: rows.length > cursor + limit ? String(cursor + limit) : '',
      }
    }
    const data: MarkDraft = input
    const key = id || data.id
    const old = marks.get(key)
    if (id && (!old || old.revision !== data.revision)) return null
    if (method === 'delete') {
      marks.delete(key)
      return {}
    }
    if (!old && !visible.has(data.articleId)) return null
    if (!id && old) return { id: key, revision: old.revision }
    const mark: Mark = {
      ...data,
      id: key,
      articleId: old?.articleId ?? data.articleId,
      anchor: data.anchor ?? old?.anchor ?? null,
      title: '',
      availability: 'available',
      updatedAt: now,
      revision: data.revision + 1,
    }
    marks.set(key, mark)
    return { id: key, revision: mark.revision }
  }
  if (area === 'folders') {
    if (method === 'get') {
      const ids = [...favorites.keys()].filter((k) => visible.has(k))
      return {
        total: ids.length,
        ungrouped: ids.filter((k) => !groups(k).length).length,
        items: [...folders].map(([id, g]) => ({
          id,
          name: g.name,
          count: ids.filter((k) => g.ids.has(k)).length,
        })),
      }
    }
    if (id && !folders.has(id)) return null
    if (op === 'articles') {
      if (!visible.has(articleId) || !favorites.has(articleId)) return null
      const g = folders.get(id)!
      if (method === 'put') g.ids.add(articleId)
      else g.ids.delete(articleId)
      return {}
    }
    if (method === 'delete') {
      folders.delete(id)
      return {}
    }
    const name = String(input.name).trim()
    if ([...folders].some(([key, g]) => key !== id && g.name.toLowerCase() === name.toLowerCase()))
      return null
    const key = id || crypto.randomUUID()
    folders.set(key, { name, ids: folders.get(key)?.ids ?? new Set() })
    return { id: key, name }
  }
  if (area === 'favorites' && method === 'delete') {
    const a = articles.find((a) => a.id === id)
    if (a) demoFavorite(a, false)
    return {}
  }
  if (area === 'calendar') {
    const days = [...dates]
      .map(([date, items]) => ({
        date,
        count: [...items.keys()].filter((i) => visible.has(i)).length,
      }))
      .filter((d) => d.date.startsWith(String(params.month)) && d.count)
      .sort((a, b) => a.date.localeCompare(b.date))
    return { days, today }
  }
  if (area === 'settings' || (area === 'history' && method === 'delete')) {
    if (method !== 'get') {
      if (input.epoch !== settings.epoch) return null
      settings.epoch++
      if (area === 'settings') settings.mode = input.mode
      if (input.clear || input.all) {
        positions.clear()
        dates.clear()
      } else if (id) {
        positions.delete(id)
        for (const m of dates.values()) m.delete(id)
      }
    }
    return settings
  }
  if (area === 'articles') {
    const prev = positions.get(id)
    if (op === 'state')
      return { ...settings, folderIds: groups(id), progress: prev ?? null, later: later.has(id) }
    const w: ProgressWrite = input
    if (settings.mode !== 'enabled' || w.epoch !== settings.epoch) return null
    if (prev?.lastWriteId === w.writeId) return prev
    if (w.baseRevision !== (prev?.revision ?? 0)) return null
    const pos = {
      percent: w.visitOnly ? (prev?.percent ?? 0) : w.percent,
      anchor: w.visitOnly ? (prev?.anchor ?? null) : w.anchor,
      revision: w.baseRevision + 1,
      lastReadAt: now,
      lastWriteId: w.writeId,
    }
    positions.set(id, pos)
    if (!dates.has(today)) dates.set(today, new Map())
    dates.get(today)!.set(id, now)
    return pos
  }
  if (area === 'later' && id) {
    if (method === 'delete') later.delete(id)
    else if (!later.has(id)) later.set(id, now)
    return { later: later.has(id) }
  }
  const start = Number(params.cursor) || 0,
    limit = Number(params.limit) || 20
  const rows = articles
    .flatMap(({ id: entryId, title, category, cover }) => {
      const folderIds = groups(entryId)
      const isFavorited = favorites.has(entryId)
      if (
        area === 'favorites' &&
        params.folder &&
        params.folder !== 'all' &&
        (params.folder === 'ungrouped'
          ? folderIds.length
          : !folderIds.includes(String(params.folder)))
      )
        return []
      const p = positions.get(entryId)
      const savedAt =
        area === 'days'
          ? dates.get(id)?.get(entryId)
          : area === 'favorites'
            ? favorites.get(entryId)
            : area === 'later'
              ? later.get(entryId)
              : p?.lastReadAt
      return savedAt && (!params.unfinished || p?.percent !== 100)
        ? [
            {
              id: entryId,
              folderIds,
              title,
              category,
              isFavorited,
              cover,
              savedAt,
              progress: p?.percent,
            },
          ]
        : []
    })
    .sort((a, b) => b.savedAt.localeCompare(a.savedAt))
  return {
    items: rows.slice(start, start + limit),
    nextCursor: rows.length > start + limit ? String(start + limit) : '',
  }
}

export function detachDemoMarks(id: string) {
  for (const { marks } of shelves.values())
    for (const m of marks.values())
      if (m.articleId === id) {
        if (m.kind === 'note')
          marks.set(m.id, {
            ...m,
            anchor: null,
            articleId: '',
            revision: m.revision + 1,
            updatedAt: new Date().toISOString(),
          })
        else marks.delete(m.id)
      }
}
