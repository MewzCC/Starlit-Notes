const covers = [
  'crossing-clouds',
  'make-an-island',
  'drive-by-touch',
  'night-sea',
  'responsive-camera',
  'letters',
]
export function noteCover(id: string) {
  const index = covers.indexOf(id)
  const hash = Array.from(id).reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 6, 0)
  return '/notes/' + (index < 0 ? hash : index) + '.webp'
}
