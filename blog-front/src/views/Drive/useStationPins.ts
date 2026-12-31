import { useCallback, useLayoutEffect, useRef } from 'react'
import type { IslandPin } from './island'

type Bounds = { left: number; right: number; top: number; bottom: number }
type PinSizes = Partial<Record<IslandPin, { w: number; h: number; minor: boolean }>>
const obstacles = [
  '.drift__welcome .drift__eyebrow',
  '.drift__welcome h1',
  '.drift__welcome p',
  '.drift__welcome .drift__primary',
  '.drift__tools',
  '.drift__clock',
  '.drift__journey',
  '.drift__passing',
  '.drift__map',
  '.drift__dashboard',
  '.drift__touch',
  '.drift__speed',
  '.drift__achievement',
].join(',')

const overlaps = (p: Bounds, r: Bounds) =>
  p.left < r.right + 4 && p.right > r.left - 4 && p.top < r.bottom + 4 && p.bottom > r.top - 4

// Try the nearest free space first, moving towards the coast when two slots fit.
const offsets = Array.from({ length: 6 }, (_, ring) =>
  Array.from({ length: 16 }, (_, index) => {
    const angle = (Math.PI * index) / 8
    return [(Math.cos(angle) * (ring + 1)) / 2, (Math.sin(angle) * (ring + 1)) / 2] as const
  }),
).flat()

// Read the HUD after a layout change only. The WebGL projection is called every frame.
export default function useStationPins(driving: boolean, layout: string) {
  const group = useRef<HTMLElement>(null)
  const buttons = useRef<Partial<Record<IslandPin, HTMLButtonElement | null>>>({})
  const metrics = useRef({
    width: 0,
    height: 0,
    top: 0,
    sizes: {} as PinSizes,
    zones: [] as Bounds[],
  })
  const placed = useRef<Bounds[]>([])
  useLayoutEffect(() => {
    const region = group.current
    if (!region) return
    const hud = Array.from(region.parentElement!.querySelectorAll<HTMLElement>(obstacles))
    const pins = Array.from(region.querySelectorAll<HTMLButtonElement>('button'))
    const measure = () => {
      const sizes: PinSizes = {}
      for (const pin of pins) {
        sizes[pin.dataset.station as IslandPin] = {
          w: pin.offsetWidth,
          h: pin.offsetHeight,
          minor: pin.dataset.minor === 'true',
        }
      }
      const zones = hud
        .map((el) => {
          const rect = el.getBoundingClientRect()
          // Reserve final layout positions while the controls slide into view.
          // Preserve responsive transforms such as the centred mobile map.
          if (el.getAnimations?.().some((animation) => animation.id === 'island-entrance')) {
            const [x, y = 0] = getComputedStyle(el).translate.split(' ').map(parseFloat)
            rect.x -= x || 0
            rect.y -= y || 0
          }
          return rect
        })
        .filter((r) => r.height && r.width)
      metrics.current = {
        sizes,
        zones,
        width: region.clientWidth,
        height: region.clientHeight,
        top: document.querySelector('.navRoot')?.getBoundingClientRect().bottom ?? 0,
      }
    }
    measure()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(measure)
    ;[region, ...hud, ...pins].forEach((el) => observer.observe(el))
    const controller = new AbortController()
    region.parentElement!.addEventListener('animationend', measure, { signal: controller.signal })
    return () => {
      controller.abort()
      observer.disconnect()
    }
  }, [driving, layout])
  const project = useCallback(
    (id: IslandPin, x: number, y: number, drive: boolean, first: boolean) => {
      // The engine has already changed camera targets during a HUD exit.
      // Leave the outgoing badges anchored until the next layout takes over.
      if (group.current?.inert) return
      if (first) placed.current = []
      const pin = buttons.current[id]
      if (!pin) return
      const { width, height, zones, sizes, top } = metrics.current
      const size = sizes[id]
      let hidden = x < 6 || x > 94 || y < 16 || y > 90
      let dx = 0,
        dy = 0
      if (size) {
        const gap = drive ? 0 : width > 760 ? 10 : 5
        const mid = (x * width) / 100,
          bottom = (y * height) / 100 - gap
        const boundsAt = (dx: number, dy: number) => ({
          left: mid + dx - size.w / 2,
          right: mid + dx + size.w / 2,
          top: bottom - dy - size.h,
          bottom: bottom - dy + gap + 2,
        })
        const blocked = (b: Bounds) =>
          b.left < 4 ||
          b.right > width - 4 ||
          b.top < top ||
          b.bottom > height - 5 ||
          zones.some((r) => overlaps(b, r)) ||
          placed.current.some((r) => overlaps(b, r))
        let bounds = boundsAt(0, 0)
        hidden = blocked(bounds)
        if (!drive) {
          // A group of close buildings should still have individual destinations.
          // Keep each line anchored to the real projected point when a badge moves.
          if (hidden && x >= 0 && x <= 100 && y >= 0 && y <= 100) {
            const side = x > 50 ? 1 : -1
            for (const [u, v] of offsets) {
              const sx = u * side * (size.w + 6),
                sy = v * (size.h + 6)
              if (id !== 'mailbox' && !size.minor && Math.hypot(sx, sy) > size.w * 0.85) continue
              const candidate = boundsAt(sx, sy)
              if (blocked(candidate)) continue
              bounds = candidate
              hidden = false
              dx = sx
              dy = sy
              break
            }
          }
          const style = pin.style
          const variable = (name: string, value: string) => {
            if (style.getPropertyValue(name) !== value) style.setProperty(name, value)
          }
          variable('--stem-length', Math.hypot(dx, gap + dy) + 'px')
          variable('--stem-angle', Math.atan2(dx, gap + dy) + 'rad')
          variable('--dot-x', -dx + 'px')
          variable('--dot-y', gap + dy + 'px')
        }
        if (!hidden) placed.current.push(bounds)
      }
      pin.classList.toggle('is-outside', hidden)
      if (hidden) return
      const left = Number((x + (dx ? (dx * 100) / width : 0)).toFixed(2)) + '%',
        vertical = Number((y - (dy ? (dy * 100) / height : 0)).toFixed(2)) + '%'
      if (pin.style.left !== left) pin.style.left = left
      if (pin.style.top !== vertical) pin.style.top = vertical
    },
    [],
  )
  return { group, buttons, project }
}
