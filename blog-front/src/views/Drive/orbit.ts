import * as T from 'three'
import { cloudBounds } from './planetClouds'

// Keep the planet at the focus of a slightly eccentric orbit. Periapsis
// faces the camera so the far side isn't projected onto the cloud deck.
const semiMajor = cloudBounds.top + 61
const eccentricity = 0.104
const semiMinor = semiMajor * Math.sqrt(1 - eccentricity ** 2)
const orbitEnd = 0.16

function positionAt(out: T.Vector3, phase: number) {
  return out.set(semiMinor * Math.cos(phase), semiMajor * (Math.sin(phase) - eccentricity), 0)
}

export function buildOrbit(earth: T.Group, probe?: T.Group) {
  const orbit = new T.Group()
  earth.add(orbit)
  const track = new T.Group()
  orbit.add(track)
  track.rotation.set(0.535, 0, 0.39, 'ZXY')
  const colors: number[] = []
  const points = Array.from({ length: 241 }, (_, i) => {
    const angle = (i / 240) * Math.PI * 2
    // The near arc catches more light than the far arc.
    colors.push(1, 1, 1, 0.45 + 0.2 * Math.sin(angle))
    return positionAt(new T.Vector3(), angle)
  })
  const line = new T.Line(
    new T.BufferGeometry()
      .setFromPoints(points)
      .setAttribute('color', new T.Float32BufferAttribute(colors, 4)),
    new T.LineBasicMaterial({
      color: '#a8edff',
      vertexColors: true,
      transparent: true,
      depthWrite: false,
      fog: false,
    }),
  )
  line.name = 'satellite-track'
  line.renderOrder = 22
  track.add(line)
  const craft = new T.Group()
  orbit.add(craft)
  craft.name = 'satellite'
  const finish = new T.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.48,
    emissive: '#18243b',
    fog: false,
    transparent: true,
  })
  const attach = (probe: T.Group) => {
    probe.scale.setScalar(5.8)
    probe.rotation.set(0.28, -0.36, -0.23)
    probe.traverse((obj) => {
      if (!(obj instanceof T.Mesh)) return
      obj.material.dispose()
      obj.material = finish
      obj.renderOrder = 23
    })
    craft.add(probe)
  }
  if (probe) attach(probe)
  const dot = new T.Mesh(
    new T.SphereGeometry(2, 12, 8),
    new T.MeshBasicMaterial({ color: '#acfff7', fog: false }),
  )
  dot.name = 'satellite-marker'
  track.add(dot)
  const direction = new T.Vector3()
  const origin = new T.Vector3()
  const orientation = new T.Matrix4()
  const animate = (progress: number, time: number, aspect: number) => {
    orbit.visible = progress < orbitEnd
    if (!orbit.visible) return
    direction.set(560, 660 * Math.min(1, aspect), 645)
    orbit.quaternion.setFromRotationMatrix(orientation.lookAt(direction, origin, orbit.up))
    const phase = 0.52 - time * 0.295
    const fade = 1 - T.MathUtils.smoothstep(progress, 0.075, orbitEnd)
    line.material.opacity = finish.opacity = fade
    dot.scale.setScalar(fade)
    positionAt(dot.position, phase + Math.PI)
    positionAt(craft.position, phase).applyQuaternion(track.quaternion)
    craft.rotation.z = Math.sin(time * 0.68) * 0.24
  }
  return Object.assign(animate, { attach })
}
