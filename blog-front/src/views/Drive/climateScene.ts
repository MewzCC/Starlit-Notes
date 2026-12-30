import * as T from 'three'
import type { Conditions, Decoration } from '../../api/island'

// All scenery stays local to the island layer and is disposed by the engine.
export function buildClimateScene(scene: T.Scene, floor: (x: number, z: number) => number) {
  const positions = new Float32Array(660 * 3)
  for (let i = 0; i < positions.length; i += 3) {
    positions[i] = Math.random() * 110 - 55
    positions[i + 1] = Math.random() * 65 + 3
    positions[i + 2] = Math.random() * 100 - 50
  }
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.BufferAttribute(positions, 3))
  const material = new T.PointsMaterial({
    color: '#dcefff',
    size: 0.16,
    transparent: true,
    opacity: 0.8,
    depthWrite: false,
  })
  const precipitation = new T.Points(geometry, material)
  precipitation.frustumCulled = false
  scene.add(precipitation)
  const streaks = new Float32Array(660 * 6)
  const rainGeometry = new T.BufferGeometry()
  rainGeometry.setAttribute('position', new T.BufferAttribute(streaks, 3))
  const rain = new T.LineSegments(
    rainGeometry,
    new T.LineBasicMaterial({
      color: '#c5e4f5',
      transparent: true,
      opacity: 0.5,
      depthWrite: false,
    }),
  )
  rain.frustumCulled = false
  scene.add(rain)
  const updateStreaks = () => {
    for (let i = 0; i < 660; i++) {
      const x = positions[i * 3],
        y = positions[i * 3 + 1],
        z = positions[i * 3 + 2]
      streaks.set([x, y, z, x - 0.12, y + 1.2, z], i * 6)
    }
    rainGeometry.attributes.position.needsUpdate = true
  }
  updateStreaks()
  const groups = Object.fromEntries(
    ['spring', 'christmas', 'birthday'].map((key) => [key, new T.Group()]),
  ) as Record<Decoration, T.Group>
  Object.values(groups).forEach((group) => scene.add(group))
  const red = new T.MeshStandardMaterial({ color: '#d93f47', roughness: 0.6 })
  const gold = new T.MeshStandardMaterial({
    color: '#ffd27b',
    emissive: '#d88b24',
    emissiveIntensity: 0.4,
  })
  const green = new T.MeshStandardMaterial({ color: '#247d56', roughness: 0.9 })
  const cream = new T.MeshStandardMaterial({ color: '#fff1d6' })
  const pink = new T.MeshStandardMaterial({ color: '#f49bad' })
  const mesh = (
    group: T.Group,
    shape: T.BufferGeometry,
    paint: T.Material,
    x: number,
    y: number,
    z: number,
  ) => {
    const item = new T.Mesh(shape, paint)
    item.position.set(x, y, z)
    item.castShadow = true
    group.add(item)
    return item
  }
  for (let i = 0; i < 8; i++) {
    const angle = (i / 8) * Math.PI * 2
    const x = Math.cos(angle) * 10,
      z = Math.sin(angle) * 10
    const y = floor(x, z)
    mesh(groups.spring, new T.CylinderGeometry(0.08, 0.08, 5), gold, x, y + 2.5, z)
    mesh(groups.spring, new T.SphereGeometry(0.65, 12, 8), red, x, y + 4.7, z)
    mesh(groups.spring, new T.CylinderGeometry(0.08, 0.08, 0.7), gold, x, y + 3.8, z)
    const bx = Math.cos(angle) * 8,
      bz = Math.sin(angle) * 8
    const by = floor(bx, bz)
    mesh(groups.birthday, new T.CylinderGeometry(0.035, 0.035, 3), cream, bx, by + 1.5, bz)
    const balloon = mesh(
      groups.birthday,
      new T.SphereGeometry(0.65, 12, 8),
      i % 2 ? pink : gold,
      bx,
      by + 3.5,
      bz,
    )
    balloon.scale.y = 1.3
  }
  for (const x of [-9, 9]) {
    const z = -7,
      y = floor(x, z)
    mesh(groups.christmas, new T.CylinderGeometry(0.3, 0.4, 1.6), gold, x, y + 0.8, z)
    for (let tier = 0; tier < 3; tier++)
      mesh(
        groups.christmas,
        new T.ConeGeometry(2.6 - tier * 0.65, 3, 12),
        green,
        x,
        y + 2.5 + tier * 1.8,
        z,
      )
    mesh(groups.christmas, new T.OctahedronGeometry(0.65), gold, x, y + 7, z)
    for (let i = 0; i < 10; i++) {
      const a = i * 2.4,
        radius = 1.2 + (i % 3) * 0.4
      mesh(
        groups.christmas,
        new T.SphereGeometry(0.2, 8, 6),
        i % 2 ? red : gold,
        x + Math.cos(a) * radius,
        y + 2 + (i % 3) * 1.4,
        z + Math.sin(a) * radius,
      )
    }
    for (let i = 0; i < 3; i++)
      mesh(
        groups.christmas,
        new T.BoxGeometry(1, 0.8, 1),
        i % 2 ? red : gold,
        x - 2 + i * 1.3,
        y + 0.4,
        z + 2,
      )
  }
  const cakeY = floor(0, -9)
  mesh(groups.birthday, new T.CylinderGeometry(2, 2, 0.9, 24), cream, 0, cakeY + 0.45, -9)
  mesh(groups.birthday, new T.CylinderGeometry(1.5, 1.5, 0.8, 24), pink, 0, cakeY + 1.3, -9)
  for (let i = 0; i < 5; i++) {
    const x = (i - 2) * 0.45
    mesh(groups.birthday, new T.CylinderGeometry(0.06, 0.06, 0.5), cream, x, cakeY + 1.95, -9)
    mesh(groups.birthday, new T.OctahedronGeometry(0.12), gold, x, cakeY + 2.3, -9)
  }
  const sparksArray = new Float32Array(180 * 3)
  const sparksGeometry = new T.BufferGeometry()
  sparksGeometry.setAttribute('position', new T.BufferAttribute(sparksArray, 3))
  const sparksMaterial = new T.PointsMaterial({
    color: '#ffd27b',
    size: 0.3,
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
  })
  const sparks = new T.Points(sparksGeometry, sparksMaterial)
  sparks.frustumCulled = false
  groups.spring.add(sparks)
  let elapsed = 0
  return {
    update(
      dt: number,
      weather: Conditions['weather'],
      decoration: Decoration | undefined,
      moving: boolean,
      visible: boolean,
      low: boolean,
    ) {
      precipitation.visible = visible && weather === 'snow'
      rain.visible = visible && weather === 'rain'
      rainGeometry.setDrawRange(0, low ? 520 : 1320)
      geometry.setDrawRange(0, low ? 260 : 660)
      material.size = weather === 'snow' ? 0.24 : 0.1
      if (moving && (precipitation.visible || rain.visible)) {
        for (let i = 0; i < positions.length; i += 3) {
          positions[i + 1] -= dt * (weather === 'snow' ? 2.2 : 24)
          positions[i] += dt * (weather === 'snow' ? 0.5 : 2)
          if (positions[i + 1] < 0) positions[i + 1] = 65
          if (positions[i] > 55) positions[i] = -55
        }
        geometry.attributes.position.needsUpdate = true
        if (rain.visible) updateStreaks()
      }
      for (const key of Object.keys(groups) as Decoration[])
        groups[key].visible = visible && decoration === key
      sparks.visible = moving
      if (decoration === 'spring' && moving) {
        elapsed += dt
        const phase = (elapsed % 4) / 4
        for (let i = 0; i < 180; i++) {
          const a = i * 2.39996,
            elevation = (i / 180) * Math.PI
          const radius = phase * 13
          sparksArray[i * 3] = Math.cos(a) * Math.sin(elevation) * radius
          sparksArray[i * 3 + 1] = 24 + Math.cos(elevation) * radius - phase * phase * 9
          sparksArray[i * 3 + 2] = -9 + Math.sin(a) * Math.sin(elevation) * radius
        }
        sparksGeometry.attributes.position.needsUpdate = true
        sparksMaterial.opacity = 1 - phase
      }
    },
  }
}
