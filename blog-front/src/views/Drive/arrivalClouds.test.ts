import { expect, it } from 'vitest'
import { MathUtils, PerspectiveCamera, Vector3 } from 'three'
import { arrivalAtmosphere } from './arrivalClouds'
import { arrivalPose, createArrivalJourney, orbitDuration } from './journey'
import { coastEntry, coastalMist, overviewRadius } from './planetSpace'

it('counts only the part of the orbital frame spent approaching the clouds', () => {
  const journey = createArrivalJourney()
  journey.step(orbitDuration - 0.01, false)
  journey.step(0.025, false)
  expect(journey.elapsed).toBeCloseTo(0.015)
})

it('conceals local geometry until the camera is inside the cloud bank', () => {
  expect(coastalMist(0.43)).toBe(0)
  expect(coastalMist(coastEntry)).toBe(1)
  expect(coastalMist(coastEntry + 0.001)).toBeCloseTo(1, 4)
  expect(coastalMist(0.72)).toBe(0)
})

it('preserves the original billows and clearing timing', () => {
  expect(arrivalAtmosphere(0)).toEqual({ cover: 0, clearing: 0, travel: 0 })
  expect(arrivalAtmosphere(0.43).travel).toBe(0)
  expect(arrivalAtmosphere(0.53).travel).toBeGreaterThan(0)
  expect(arrivalAtmosphere(0.53).cover).toBe(0)
  expect(arrivalAtmosphere(0.6).cover).toBeCloseTo(0.5)
  for (const p of [0.63, 0.64, 0.65]) {
    expect(arrivalAtmosphere(p).cover).toBe(1)
  }
  for (let i = 72; i <= 100; i++) {
    const state = arrivalAtmosphere(i / 100)
    expect(state.clearing).toBeCloseTo(MathUtils.smoothstep(i / 100, 0.72, 1))
    expect(state.cover).toBeCloseTo(1 - state.clearing)
  }
  expect(arrivalAtmosphere(1)).toEqual({ cover: 0, clearing: 1, travel: 1 })
})

it.each([0.34, 0.46, 1, 1.16, 1.17, 1.6, 2.4])(
  'keeps the landing point in frame throughout the descent at aspect %s',
  (aspect) => {
    const camera = new PerspectiveCamera(40, aspect, 1, 150000)
    const r = overviewRadius(aspect)
    const wide = aspect > 1.16
    const lateral = wide ? 0.145 * r * Math.min(aspect, 2.55) : 0
    const focus = new Vector3(
      -Math.cos(0.75) * lateral,
      wide ? -3 : 0.068 * r,
      Math.sin(0.75) * lateral,
    )
    const dest = new Vector3(Math.sin(0.75), 0.85, Math.cos(0.75)).multiplyScalar(r).add(focus)
    for (let i = 45; i <= 120; i++) {
      const pose = arrivalPose(i / 120, dest, focus, aspect)
      camera.position.copy(pose.position)
      camera.lookAt(pose.focus)
      camera.updateMatrixWorld()
      const centre = new Vector3().project(camera)
      expect(Math.abs(centre.x)).toBeLessThan(0.55)
      expect(Math.abs(centre.y)).toBeLessThan(0.2)
    }
  },
)
