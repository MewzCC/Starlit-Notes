// @vitest-environment node
import { readFile } from 'node:fs/promises'
import { expect, it } from 'vitest'
import { Group, Line, Mesh, PerspectiveCamera, Ray, Vector3, type LineBasicMaterial } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { arrivalPose, arrivalProgress, orbitDuration } from '../../../src/views/Drive/journey'
import { buildOrbit } from '../../../src/views/Drive/orbit'
import { frameApproach, overviewRadius, planetScale } from '../../../src/views/Drive/planetSpace'
import { cloudBounds } from '../../../src/views/Drive/planetClouds'

it('keeps the projected orbit and the full satellite outside the clouds all the way to fade-out', async () => {
  const file = await readFile(new URL('../../../public/assets/observatory.glb', import.meta.url))
  const { scene: probe } = await new GLTFLoader().parseAsync(
    file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength),
    '',
  )
  const earth = new Group()
  const update = buildOrbit(earth, probe)
  const track = earth.getObjectByName('satellite-track') as Line
  const craft = earth.getObjectByName('satellite')!
  const points = track.geometry.getAttribute('position')
  const body = probe.getObjectByProperty('isMesh', true) as Mesh
  body.geometry.computeBoundingBox()
  const corners = Array.from({ length: 8 }, (_, i) => {
    const { min, max } = body.geometry.boundingBox!
    return new Vector3(i & 1 ? max.x : min.x, i & 2 ? max.y : min.y, i & 4 ? max.z : min.z)
  })
  const point = new Vector3(),
    ray = new Ray()
  for (const aspect of [0.26, 0.34, 0.46, 0.6, 0.75, 1, 1.16, 1.17, 1.44, 1.6, 1.78, 2.4]) {
    const camera = new PerspectiveCamera(40, aspect, 8, 150000)
    const scale = planetScale(aspect)
    earth.scale.setScalar(scale)
    earth.position.set(0, -140 * scale, 0)
    const r = overviewRadius(aspect)
    const wide = aspect > 1.16
    const lateral = wide ? 0.145 * r * Math.min(aspect, 2.55) : 0
    const focus = new Vector3(
      -Math.cos(0.75) * lateral,
      wide ? -3 : 0.068 * r,
      Math.sin(0.75) * lateral,
    )
    const destination = new Vector3(Math.sin(0.75), 0.85, Math.cos(0.75))
      .multiplyScalar(r)
      .add(focus)
    let minTrack = Infinity,
      minCraft = Infinity,
      edge = 0,
      partial = false
    // The distance to the viewing ray catches intersections in the image,
    // including perspective foreshortening of the arc behind the planet.
    function checkProjection() {
      ray.direction.subVectors(point, camera.position).normalize()
      const radius = ray.distanceToPoint(earth.position) / scale
      point.project(camera)
      edge = Math.max(edge, Math.abs(point.x), Math.abs(point.y))
      return radius
    }
    for (let frame = 0; frame < 60 * 6; frame++) {
      const t = frame / 60
      const p = arrivalProgress(t - orbitDuration)
      update(p, t, aspect)
      if (!craft.parent!.visible) break
      const opacity = (track.material as LineBasicMaterial).opacity
      if (opacity < 1 && opacity > 0) partial = true
      earth.updateMatrixWorld()
      frameApproach(camera, p)
      const pose = arrivalPose(p, destination, focus, aspect)
      camera.position.copy(pose.position)
      camera.lookAt(pose.focus)
      camera.updateMatrixWorld()
      ray.origin.copy(camera.position)
      for (let i = 0; i < points.count; i++) {
        point.fromBufferAttribute(points, i).applyMatrix4(track.matrixWorld)
        minTrack = Math.min(minTrack, checkProjection())
      }
      for (const v of corners) {
        point.copy(v).applyMatrix4(body.matrixWorld)
        minCraft = Math.min(minCraft, checkProjection())
      }
    }
    expect(partial).toBe(true)
    expect(craft.parent!.visible).toBe(false)
    expect.soft(minTrack, 'track ' + aspect).toBeGreaterThan(cloudBounds.top + 8)
    expect.soft(minCraft, 'wings ' + aspect).toBeGreaterThan(cloudBounds.top + 8)
    expect.soft(edge, 'framing ' + aspect).toBeLessThan(0.98)
    frameApproach(camera, 0.4)
    expect(camera.view?.enabled).toBe(false)
    expect(camera.zoom).toBe(1)
  }
})
