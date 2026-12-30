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
