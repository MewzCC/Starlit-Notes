import { afterEach, expect, it, vi } from 'vitest'

function setBase(name: string, content: string) {
  const meta = document.createElement('meta')
  meta.name = name
  meta.content = content
  document.head.append(meta)
}

afterEach(() => {
  delete window.islandDownloads
  vi.unstubAllGlobals()
  document
    .querySelectorAll('meta[name="media-cdn"],meta[name="public-bucket"]')
    .forEach((m) => m.remove())
  vi.resetModules()
})

const original = '/uploads/image_abc-123.jpg'

it('starts each GLB once and transfers the requests to the lazy loader', async () => {
  const { islandModel, stationModel, startModels, takeModel, parseModel } = await import('./media')
  const fetch = vi.fn(async () => new Response(new Uint8Array([1, 2, 3])))
  vi.stubGlobal('fetch', fetch)
  startModels()
  startModels()
  const parse = async (bytes: ArrayBuffer) => bytes.byteLength
  expect((await takeModel(stationModel)).byteLength).toBe(3)
  expect(await parseModel(islandModel, parse)).toBe(3)
  expect(fetch).toHaveBeenCalledTimes(2)
  expect(window.islandDownloads?.size).toBe(0)
})

it('falls back once to the origin when the early CDN response cannot be parsed', async () => {
  setBase('media-cdn', 'https://edge.example.test')
  const { islandModel, startModels, parseModel } = await import('./media')
  const fetch = vi.fn(async (url: string) => new Response(url.startsWith('/') ? 'GLB' : 'HTML'))
  vi.stubGlobal('fetch', fetch)
  startModels()
  const parse = vi.fn().mockRejectedValueOnce(new Error('invalid GLB')).mockResolvedValueOnce('ok')
  await expect(parseModel(islandModel, parse)).resolves.toBe('ok')
  expect(fetch).toHaveBeenCalledTimes(3)
  expect(fetch.mock.calls.at(-1)?.[0]).toBe(islandModel)
})

it('uses the same origin by default and leaves external and signed URLs intact', async () => {
  const { previewSources } = await import('./media')
  expect(previewSources(original).srcSet).toContain(original + '?w=768 768w')
  for (const src of ['https://example.com/cover.jpg', original + '?sig=test', '/notes/1.webp']) {
    expect(previewSources(src)).toEqual({ src })
  }
})

it('uses only the configured public bucket for uploaded media', async () => {
  setBase('public-bucket', 'https://example.test/bucket')
  const { mediaURL, previewSources } = await import('./media')
  expect(mediaURL(original)).toBe('https://example.test/bucket/image_abc-123.jpg')
  expect(previewSources(original).src).toBe(
    'https://example.test/bucket/thumb_384_image_abc-123.jpg.webp',
  )
  expect(mediaURL('/assets/island/archipelago.glb')).toBe('/assets/island/archipelago.glb')
})

it('recovers from CDN errors without a loop and keeps object keys unchanged', async () => {
  setBase('media-cdn', 'https://edge.example.test')
  const { previewSources, mediaURL, recoverImage, loadModel } = await import('./media')
  const img = document.createElement('img')
  const sources = previewSources(original)
  img.src = sources.src
  img.srcset = sources.srcSet!
  expect(img.src).toBe('https://edge.example.test' + original + '?w=384')
  recoverImage(img, original, 'letters')
  expect(img.getAttribute('src')).toBe(original)
  expect(img.srcset).toBe('')
  recoverImage(img, original, 'letters')
  recoverImage(img, original, 'letters')
  expect(img.getAttribute('src')).toBe('/notes/5.webp')
  expect(mediaURL('/assets/../admin')).toBe('/assets/../admin')
  const load = vi.fn().mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce('ok')
  await expect(loadModel('/assets/island/archipelago.glb', load)).resolves.toBe('ok')
  expect(load.mock.calls).toEqual([
    ['https://edge.example.test/assets/island/archipelago.glb'],
    ['/assets/island/archipelago.glb'],
  ])
})
