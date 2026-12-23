import * as T from 'three'

// One phase per pair of diagonal paws, or alternating human feet. While a foot
// bears weight its speed relative to the body cancels the forward body speed.
export function footstep(phase: number, stride: number, weight: number) {
  const cycle = (phase / (Math.PI * 2)) % 1
  if (cycle < 0.5) return { forward: stride * (0.25 - cycle) * weight, lift: 0 }
  const t = 2 * cycle - 1
  // Match both position and horizontal velocity at takeoff and landing.
  const swing = -1 - 2 * t + 12 * t * t - 8 * t * t * t
  const lift = Math.sin(Math.PI * t) ** 2 * Math.min(0.135, stride * 0.107) * weight
  return { forward: swing * stride * 0.25 * weight, lift }
}

// Planar two-link IK in the actor's local YZ plane. A planted sole is horizontal
// even at heel strike. The root gives a little at full extension, never the shoe.
export function solveLeg(length: number, forward: number, rise: number, bend: number) {
  const drop = length - rise
  const reach = Math.sqrt(Math.max(0, length * length - forward * forward))
  const lower = Math.min(0, reach - drop)
  const down = drop + lower
  const angle = Math.atan2(-forward, down)
  const flex = bend * Math.acos(T.MathUtils.clamp(Math.hypot(down, forward) / length, 0, 1))
  return { lower, hip: angle - flex, knee: flex * 2, ankle: -angle - flex }
}

export function articulateLeg(item: T.Mesh, pivot: T.Vector3, reverse: boolean) {
  const height = pivot.y
  const ankleHeight = height > 0.6 ? 0.202 : height * 0.316
  const length = height - ankleHeight
  const hip = new T.Bone(),
    knee = new T.Bone(),
    ankle = new T.Bone()
  hip.name = 'Hip'
  knee.name = 'Knee'
  ankle.name = 'Ankle'
  knee.position.y = ankle.position.y = -length / 2
  hip.add(knee)
  knee.add(ankle)
  const geometry = item.geometry
  const positions = geometry.getAttribute('position')
  const index = new T.Uint16BufferAttribute(new Uint16Array(positions.count * 4), 4)
  const weights = new T.Float32BufferAttribute(new Float32Array(positions.count * 4), 4)
  for (let i = 0; i < positions.count; i++) {
    const y = -positions.getY(i) / length
    const shin = T.MathUtils.smoothstep(y, 0.289, 0.672)
    const shoe = T.MathUtils.smoothstep(y, 0.742, 0.907)
    index.setXYZW(i, 0, 1, 2, 0)
    weights.setXYZW(i, 1 - shin, shin - shoe, shoe, 0)
  }
  geometry.setAttribute('skinIndex', index)
  geometry.setAttribute('skinWeight', weights)
  const mesh = new T.SkinnedMesh(geometry, item.material)
  mesh.name = item.name
  mesh.userData = item.userData
  mesh.castShadow = item.castShadow
  mesh.receiveShadow = item.receiveShadow
  mesh.customDepthMaterial = item.customDepthMaterial
  mesh.add(hip)
  mesh.bind(new T.Skeleton([hip, knee, ankle]))
  // The bind pose is a straight leg. Include the swing arc for camera culling.
  geometry.computeBoundingSphere()
  mesh.boundingSphere = geometry.boundingSphere!.clone()
  mesh.boundingSphere.radius += 0.5
  const joint = item.parent!
  joint.remove(item)
  joint.add(mesh)
  return {
    length,
    pose(forward: number, rise: number) {
      const angles = solveLeg(length, forward, rise, reverse ? -1 : 1)
      joint.position.y += angles.lower
      joint.rotation.x = angles.hip
      knee.rotation.x = angles.knee
      ankle.rotation.x = angles.ankle
    },
    rest() {
      knee.rotation.x = ankle.rotation.x = 0
    },
    dispose() {
      mesh.skeleton.dispose()
    },
  }
}
