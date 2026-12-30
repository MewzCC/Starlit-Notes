import { noteCover } from './noteCover'

const cdn = document.querySelector<HTMLMetaElement>('meta[name="media-cdn"]')?.content || ''
const bucket = document.querySelector<HTMLMetaElement>('meta[name="public-bucket"]')?.content || ''
const uploaded = /^\/uploads\/image_[\da-f-]+\.(jpg|png|webp)$/i

// Never rewrite signed URLs, editor data, or external sources.
export function mediaURL(path: string) {
  if (uploaded.test(path) && bucket) return bucket + path.slice('/uploads'.length)
  return /^\/(notes|assets)\/(?:[\w-]+\/)*[\w-]+\.(webp|glb|png|jpe?g)$/.test(path) ||
    uploaded.test(path)
    ? cdn + path
    : path
}

export function previewSources(path: string, list = false) {
  if (!uploaded.test(path)) return { src: mediaURL(path) }
  const variant = (width: number) =>
    bucket && !cdn
      ? bucket + '/thumb_' + width + '_' + path.slice('/uploads/'.length) + '.webp'
      : cdn + path + '?w=' + width
  return {
    src: variant(384),
    srcSet: variant(384) + ' 384w, ' + variant(768) + ' 768w',
    sizes: list ? '(max-width:760px) 96px, 17vw' : '(max-width:760px) 48vw, 320px',
  }
}

export function recoverImage(img: HTMLImageElement, original: string, id?: string) {
  const fallback = id ? noteCover(id) : original
  const src = img.getAttribute('src')
  if (src === fallback) return
  img.removeAttribute('srcset')
  img.src = original && src !== original ? original : fallback
}

export async function loadModel<T>(path: string, load: (url: string) => Promise<T>) {
  const url = mediaURL(path)
  if (url === path) return load(path)
  return load(url).catch(() => load(path))
}

// The inline bootstrap and the lazy 3D entry are separate bundles. Hand off the
// actual request, not a preload hint that can expire before the loader executes.
declare global {
  interface Window {
    islandDownloads?: Map<string, Promise<ArrayBuffer>>
  }
}

export const islandModel = '/assets/island/archipelago.glb'
export const stationModel = '/assets/observatory.glb'

async function fetchModel(url: string, priority: RequestPriority = 'auto') {
  const response = await fetch(url, { mode: 'cors', credentials: 'same-origin', priority })
  if (!response.ok) throw new Error('模型加载失败 (' + response.status + ')')
  return response.arrayBuffer()
}

export function startModels() {
  const downloads = (window.islandDownloads ??= new Map())
  for (const path of [islandModel, stationModel]) {
    if (downloads.has(path)) continue
    const request = fetchModel(mediaURL(path), 'low')
    downloads.set(path, request)
    // No unhandled rejection if the visitor leaves before Three.js starts.
    void request.catch(() => {
      if (downloads.get(path) === request) downloads.delete(path)
    })
  }
}

export function takeModel(path: string) {
  return parseModel(path, async (bytes) => bytes)
}

export function parseModel<T>(path: string, parse: (data: ArrayBuffer, url: string) => Promise<T>) {
  const request = window.islandDownloads?.get(path)
  window.islandDownloads?.delete(path)
  // A CDN can return an HTML error page with a 200 status. Keep decoding
  // inside loadModel so this also falls back to the same-origin GLB.
  return loadModel(path, async (url) => {
    const bytes = request && url === mediaURL(path) ? request : fetchModel(url)
    return parse(await bytes, url)
  })
}
