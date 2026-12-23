import { expect, it } from 'vitest'
import { BoxGeometry, Group, Mesh, SkinnedMesh, Vector3 } from 'three'
import { articulateLeg, footstep, solveLeg } from './stride'
import { createFooting } from './footing'

it('plants a foot through each half stride and raises the opposite one', () => {
  for (const stride of [0.615, 0.688, 0.948, 1.034]) {
    for (let n = 0; n <= 100; n++) {
      const t = n / 100
      const one = footstep(t * Math.PI, stride, 1),
        other = footstep((1 + t) * Math.PI, stride, 1)
      expect(one.forward + t * stride * 0.5).toBeCloseTo(stride * 0.25, 6)
      expect(one.lift).toBeCloseTo(0)
      expect(other.lift).toBeGreaterThanOrEqual(0)
      if (n === 50) expect(other.lift).toBeGreaterThan(0.06)
    }
  }
})
it('supports both bending directions with level soles at the target', () => {
  for (const bend of [-1, 1])
    for (const rise of [-0.06, 0, 0.04, 0.112]) {
      const length = 0.536,
        forward = 0.251
      const { lower, hip, knee, ankle } = solveLeg(length, forward, rise, bend)
      expect(hip + knee + ankle).toBeCloseTo(0)
      expect(((Math.sin(hip) + Math.sin(hip + knee)) * -length) / 2).toBeCloseTo(forward)
      expect(length + lower - ((Math.cos(hip) + Math.cos(hip + knee)) * length) / 2).toBeCloseTo(
        rise,
      )
    }
})
it('skins the boot to a pivot below the knee and releases it on impact', () => {
  const joint = new Group(),
    pivot = new Vector3(0.211, 0.738, 0)
  const item = new Mesh(new BoxGeometry(0.35, 0.738, 0.53, 1, 8, 1).translate(0, -0.369, 0))
  joint.position.copy(pivot)
  joint.add(item)
  const leg = articulateLeg(item, pivot, false)
  const mesh = joint.children[0] as SkinnedMesh
  const point = new Vector3()
  const position = mesh.geometry.getAttribute('position')
  for (const rise of [0, 0.116]) {
    joint.position.copy(pivot)
    leg.pose(0.224, rise)
    joint.updateMatrixWorld(true)
    mesh.skeleton.update()
    for (let i = 0; i < position.count; i++) {
      if (position.getY(i) > -0.7) continue
      mesh.getVertexPosition(i, point).applyMatrix4(mesh.matrixWorld)
      expect(point.y).toBeCloseTo(rise, 4)
      expect(point.z - position.getZ(i)).toBeCloseTo(0.224, 4)
    }
  }
  leg.rest()
  expect(mesh.skeleton.bones.every((b) => b.rotation.x === 0)).toBe(true)
  leg.dispose()
  mesh.geometry.dispose()
})
it('samples painted kerbs over the road, independent of mesh order', () => {
  const surface = createFooting()
  const kerb = new BoxGeometry(0.42, 0.14, 8).translate(2, 0.097, 0)
  const road = new BoxGeometry(5.4, 0.1, 12).translate(0, 0.06, 0)
  surface.paint(kerb)
  surface.paint(road)
  expect(surface.at(2, 0.065)).toBeCloseTo(0.167)
  expect(surface.at(0, -0.525)).toBeCloseTo(0.11)
  expect(surface.at(5, 0)).toBe(0)
  expect(surface.at(-2, 9)).toBe(0)
  kerb.dispose()
  road.dispose()
})
