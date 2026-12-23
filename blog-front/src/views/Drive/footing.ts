import { MathUtils, type BufferGeometry } from 'three'

// Only the fine detail on top of the Rapier floor (pavers, paint, kerbs). Bake
// it from the actual walking surfaces once, before reparenting the actor meshes.
// Heights fit in one byte, in millimetres. Slopes and jumps remain physical.
export function createFooting() {
  const scale = 10,
    width = 104 * scale,
    height = 96 * scale
  const samples = new Uint8Array(width * height)
  function paint(geometry: BufferGeometry) {
    const index = geometry.index
    if (!index) return
    const positions = geometry.getAttribute('position')
    for (let i = 0; i < index.count; i += 3) {
      const a = index.getX(i),
        b = index.getX(i + 1),
        c = index.getX(i + 2)
      const ax = positions.getX(a) * scale + width / 2,
        az = positions.getZ(a) * scale + height / 2
      const bx = positions.getX(b) * scale + width / 2,
        bz = positions.getZ(b) * scale + height / 2
      const cx = positions.getX(c) * scale + width / 2,
        cz = positions.getZ(c) * scale + height / 2
      const det = (bx - ax) * (cz - az) - (bz - az) * (cx - ax)
      if (det >= -1e-5) continue
      const ay = positions.getY(a),
        by = positions.getY(b),
        cy = positions.getY(c)
      const first = Math.max(0, Math.ceil(Math.min(ax, bx, cx))),
        last = Math.min(width - 1, Math.floor(Math.max(ax, bx, cx)))
      const top = Math.max(0, Math.ceil(Math.min(az, bz, cz))),
        bottom = Math.min(height - 1, Math.floor(Math.max(az, bz, cz)))
      for (let z = top; z <= bottom; z++)
        for (let x = first; x <= last; x++) {
          const v = ((x - ax) * (cz - az) - (z - az) * (cx - ax)) / det
          const w = ((z - az) * (bx - ax) - (x - ax) * (bz - az)) / det
          if (v < -0.0001 || w < -0.0001 || v + w > 1.0001) continue
          const slot = z * width + x
          const y = ay + (by - ay) * v + (cy - ay) * w
          samples[slot] = Math.max(samples[slot], Math.min(255, Math.round(y * 1000)))
        }
    }
  }
  function at(x: number, z: number) {
    const u = MathUtils.clamp(x * scale + width / 2, 0, width - 1.01)
    const v = MathUtils.clamp(z * scale + height / 2, 0, height - 1.01)
    const i = Math.floor(u) + Math.floor(v) * width
    return (
      MathUtils.lerp(
        MathUtils.lerp(samples[i], samples[i + 1], u % 1),
        MathUtils.lerp(samples[i + width], samples[i + width + 1], u % 1),
        v % 1,
      ) * 0.001
    )
  }
  return { paint, at }
}
