import { festivalModels } from './festivalModels'
import * as T from 'three'
import type { Conditions, Decoration } from '../../api/island'

// All scenery stays local to the island layer and is disposed by the engine.
export function buildClimateScene(scene: T.Scene, layer: number) {
  const positions = new Float32Array(2200 * 3)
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
  const streaks = new Float32Array(2200 * 6)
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
    for (let i = 0; i < 2200; i++) {
      const x = positions[i * 3],
        y = positions[i * 3 + 1],
        z = positions[i * 3 + 2]
      const j = i * 6
      streaks[j] = x
      streaks[j + 1] = y
      streaks[j + 2] = streaks[j + 5] = z
      streaks[j + 3] = x - 0.45
      streaks[j + 4] = y + 2.45
    }
    rainGeometry.attributes.position.needsUpdate = true
  }
  updateStreaks()
  const festivals = festivalModels(scene, layer)
  return {
    dispose: festivals.dispose,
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
      rainGeometry.setDrawRange(0, low ? 1500 : 4400)
      geometry.setDrawRange(0, low ? 750 : 2200)
      material.size = weather === 'snow' ? 0.49 : 0.1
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
      festivals.update(decoration, visible, moving ? dt : 0)
    },
  }
}
