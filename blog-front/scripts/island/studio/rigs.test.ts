// @vitest-environment node
import { it, expect } from 'vitest'
import { readFile } from 'node:fs/promises'
import { Box3, Mesh, Vector3 } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import RAPIER from '@dimforge/rapier3d-compat'
import { createResidentRig, type ResidentPart } from '../../../src/views/Drive/residentPhysics'
import { residentSpecs } from '../../../src/views/Drive/residents'

it('keeps all nine exported rigs articulated and free to tumble at different bearings', async () => {
  const bytes = await readFile(
    new URL('../../../public/assets/island/archipelago.glb', import.meta.url),
  )
  const { scene } = await new GLTFLoader()
    .setMeshoptDecoder(MeshoptDecoder)
    .parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), '')
  await RAPIER.init()
  const world = new RAPIER.World({ x: 0, y: -18, z: 0 })
  try {
    world.createCollider(RAPIER.ColliderDesc.cuboid(300, 0.1, 300).setTranslation(0, -0.1, 0))
    const trials = residentSpecs.flatMap(({ id }, slot) => {
      const parts: ResidentPart[] = scene.children
        .filter((m) => m.userData.resident === id)
        .map((node) => {
          const anchor = new Vector3().fromArray(node.userData.pivot)
          const box: Box3 = (node as Mesh).geometry.boundingBox!
          const name = node.userData.joint
          return {
            name,
            anchor,
            center: box.getCenter(new Vector3()).add(anchor),
            half: box.getSize(new Vector3()).multiplyScalar(0.5).addScalar(0.008),
            hinge: name.startsWith('leg'),
          }
        })
        .sort((a, b) => Number(b.name === 'torso') - Number(a.name === 'torso'))
      expect(parts).toHaveLength(6)
      return Array.from({ length: 12 }, (_, i) => {
        const rig = createResidentRig(world, parts, slot * 28 - 130, i * 28 - 130, slot)
        rig.standing.setRotation({ x: 0, y: Math.sin(i * 0.37), z: 0, w: Math.cos(i * 0.37) }, true)
        return { id, rig, speed: [2, 5, 9, 14][i % 4], tilt: 0, gap: 0 }
      })
    })
    for (let i = 0; i < 24; i++) world.step()
    for (const { rig, speed } of trials) rig.hit({ x: 0, y: 0, z: speed }, 0, 0)
    for (let step = 0; step < 75; step++) {
      world.step()
      if (step % 6 !== 5) continue
      for (const trial of trials) {
        const q = trial.rig.parts[0].body.rotation()
        trial.tilt = Math.max(
          trial.tilt,
          Math.acos(Math.max(-1, Math.min(1, 1 - 2 * (q.x * q.x + q.z * q.z)))),
        )
        trial.gap = Math.max(trial.gap, trial.rig.jointError())
      }
    }
    for (const { id, speed, tilt, gap } of trials) {
      expect(tilt, id + ' at ' + speed + ' m/s').toBeGreaterThan(0.12)
      expect(gap, id + ' at ' + speed + ' m/s').toBeLessThan(0.2)
    }
  } finally {
    world.free()
  }
}, 15000)
