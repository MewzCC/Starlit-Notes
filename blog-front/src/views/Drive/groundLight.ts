import * as T from 'three'
import type { Solid } from './models'

export type Lamp = [number, number, number, number, string]

// One texel covers 31 cm. Red is diffuse occlusion, green is spill from lanterns.
// Both channels are anchored to XZ so the projection follows steps and the sand,
// and can be sampled again in the ripples around the pier.
const pixels = 512
const span = 160
export const lightMapUV = (point: string) => `(${point}.xz/${span}. + .5)`

export function buildGroundLight() {
  const data = new Uint8Array(pixels * pixels * 2)
  const map = new T.DataTexture(data, pixels, pixels, T.RGFormat)
  map.name = 'Island • ambient and lanterns'
  map.magFilter = T.LinearFilter
  map.minFilter = T.LinearMipMapLinearFilter
  map.generateMipmaps = true
  const stamp = (
    x: number,
    z: number,
    w: number,
    d: number,
    falloff: number,
    strength: number,
    channel = 0,
  ) => {
    const texels = pixels / span
    const u0 = (x + span * 0.5) * texels - 0.5
    const v0 = (z + span * 0.5) * texels - 0.5
    const rx = w * texels * 0.5,
      rz = d * texels * 0.5
    const r = falloff * texels
    const left = Math.max(0, Math.ceil(u0 - rx - r)),
      right = Math.min(pixels - 1, Math.floor(u0 + rx + r))
    const top = Math.max(0, Math.ceil(v0 - rz - r)),
      bottom = Math.min(pixels - 1, Math.floor(v0 + rz + r))
    for (let v = top; v <= bottom; v++)
      for (let u = left; u <= right; u++) {
        const dx = Math.max(Math.abs(u - u0) - rx, 0)
        const dz = Math.max(Math.abs(v - v0) - rz, 0)
        const weight = Math.max(0, 1 - Math.sqrt(dx * dx + dz * dz) / r)
        const k = (v * pixels + u) * 2 + channel
        const tint = Math.round(255 * strength * weight * weight * (3 - 2 * weight))
        data[k] = Math.min(255, channel ? data[k] + tint : Math.max(data[k], tint))
      }
  }
  const bake = (solids: Solid[], bulbs: Lamp[], plants: Map<string, T.Mesh[]>) => {
    for (const { x, y, z, w, d, h, shape, dynamic } of solids) {
      if (dynamic || w > 20 || d > 20 || h < 0.24 || y - h / 2 > 0.45) continue
      if (shape === 'cylinder' || shape === 'cone') stamp(x, z, 0, 0, w * 0.617 + 0.96, 0.836)
      else stamp(x, z, w * 0.953, d * 0.953, Math.min(2, 0.613 + h * 0.267), 0.798)
    }
    for (const [key, group] of plants) {
      const tree = key.endsWith('Wood')
      const hedge = key.startsWith('Hedge')
      if (!tree && !hedge && !key.startsWith('Buds')) continue
      for (const m of group) {
        const { x, z } = m.position
        stamp(
          x,
          z,
          0,
          0,
          (tree ? 2.6 : hedge ? 1.63 : 0.937) * m.scale.x,
          tree ? 0.685 : hedge ? 0.84 : 0.446,
        )
      }
    }
    for (const [x, y, z, r] of bulbs) {
      if (y > 6) continue
      stamp(x, z, 0, 0, r * 1.36, Math.min(0.879, r * 0.216), 1)
    }
    map.needsUpdate = true
  }
  return { map, bake }
}
