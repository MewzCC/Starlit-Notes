import { mediaURL, previewSources, recoverImage } from './utils/media'

declare const __ISLAND_ENGINE__: string

// This inline entry runs before React. Match the persisted presentation to
// avoid downloading a large 3D scene on a classic-only visit.
function start() {
  const query = new URLSearchParams(location.search)
  const page = query.get('page') || 'home'
  if (page === 'admin' || page === 'editor') return
  let state
  try {
    state = JSON.parse(localStorage.getItem('settings-storage') || '{}').state
  } catch {
    return
  }
  const classic = query.get('presentation') === 'classic' || state?.presentation === 'classic'
  const dark =
    state?.theme === 'dark' ||
    (state?.theme === 'system' && matchMedia('(prefers-color-scheme: dark)').matches)
  const root = document.documentElement
  root.dataset.theme = dark ? 'dark' : 'light'
  function preload(
    href: string,
    as: 'image' | 'fetch',
    priority: 'high' | 'low' = 'high',
    sources?: ReturnType<typeof previewSources>,
  ) {
    const link = document.createElement('link')
    link.rel = 'preload'
    link.as = as
    link.fetchPriority = priority
    if (as === 'fetch') link.crossOrigin = 'anonymous'
    if (sources?.srcSet) {
      link.imageSizes = sources.sizes
      link.imageSrcset = sources.srcSet
    }
    link.href = href
    document.head.append(link)
    return link
  }
  if (!classic) {
    root.dataset.boot = 'island'
    if (__ISLAND_ENGINE__) {
      const engine = document.createElement('link')
      engine.rel = 'modulepreload'
      engine.href = __ISLAND_ENGINE__
      engine.crossOrigin = 'anonymous'
      engine.fetchPriority = 'low'
      document.head.append(engine)
    }
    if (page === 'home') {
      const poster = mediaURL(dark ? '/notes/1.webp' : '/notes/5.webp')
      preload(poster, 'image')
      root.style.setProperty('--boot-poster', 'url("' + encodeURI(poster) + '")')
    }
    preload(mediaURL('/assets/island/archipelago.glb'), 'fetch', 'low')
    preload(mediaURL('/assets/observatory.glb'), 'fetch', 'low')
    return
  }
  if (page === 'auth') {
    preload(dark ? '/notes/coast-night.webp' : '/notes/coast-day.webp', 'image')
    return
  }
  if (page !== 'home') return
  const feed = document.getElementById('home-feed')
  if (!feed) return
  const list = localStorage.getItem('notes-layout') === 'list'
  const articles: { cover: string; id: string }[] = JSON.parse(feed.textContent || '[]')
  const count = list || innerWidth < 960 ? 2 : innerWidth < 1560 ? 3 : innerWidth < 2040 ? 4 : 5
  root.dataset.boot = list ? 'list' : 'grid'
  root.style.setProperty('--boot-columns', String(count))
  for (const { cover } of articles.slice(0, count)) {
    if (!/^\/(notes|uploads)\/[\w.-]+$/.test(cover)) continue
    const sources = previewSources(cover, list)
    preload(sources.src, 'image', 'high', sources)
  }
  document.addEventListener(
    'readystatechange',
    () => {
      document.querySelectorAll<HTMLImageElement>('.bootGrid img').forEach((img, i) => {
        if (i >= count) return
        const { cover, id } = articles[i]
        if (!/^\/(notes|uploads)\/[\w.-]+$/.test(cover)) return
        const { src, sizes, srcSet } = previewSources(cover, list)
        img.onerror = () => recoverImage(img, cover, id)
        if (srcSet) {
          img.sizes = sizes
          img.srcset = srcSet
        }
        img.src = src
      })
    },
    { once: true },
  )
}

start()
