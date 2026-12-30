import { afterEach, expect, it, vi } from 'vitest'

function setBase(name: string, content: string) {
  const meta = document.createElement('meta')
  meta.name = name
  meta.content = content
  document.head.append(meta)
}

afterEach(() => {
  document
    .querySelectorAll('meta[name="media-cdn"],meta[name="public-bucket"]')
    .forEach((m) => m.remove())
  vi.resetModules()
})

const original = '/uploads/image_abc-123.jpg'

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
