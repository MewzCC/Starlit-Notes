import * as T from 'three'
import { expect, it } from 'vitest'
import { buildMailbox } from './mailbox'

it('raises the flag for unread mail, reverses mid-motion and respects reduced motion', () => {
  const box = buildMailbox(new T.Scene())
  const angle = () => box.hinge.rotation.x
  expect(angle()).toBeCloseTo(-Math.PI / 2)
  box.update(true, 0, 0.2, false)
  expect(angle()).toBeCloseTo(-Math.PI / 4)
  box.update(false, 1, 0.2, false)
  expect(angle()).toBeCloseTo(-Math.PI / 2)
  box.update(true, 1, 0, true)
  expect(angle()).toBeCloseTo(0)
  box.update(false, 0, 0, true)
  expect(angle()).toBeCloseTo(-Math.PI / 2)
})

it('lets rays hit both the enamel box and raised flag', () => {
  const scene = new T.Scene()
  const box = buildMailbox(scene)
  box.update(true, 1, 0, true)
  scene.updateMatrixWorld()
  const hit = (x: number, y: number, z: number) => {
    const origin = box.root.localToWorld(new T.Vector3(x, y, z))
    const direction = new T.Vector3(0, 0, -1).transformDirection(box.root.matrixWorld)
    return new T.Raycaster(origin, direction).intersectObject(box.root, true)[0]?.object
  }
  expect(hit(0, 2.2, 4)?.parent).toBe(box.root)
  expect(hit(0.8, 3.55, 4)?.parent).toBe(box.hinge)
  box.update(false, 1, 0, true)
  scene.updateMatrixWorld()
  expect(hit(0.8, 3.55, 4)).toBeUndefined()
})
