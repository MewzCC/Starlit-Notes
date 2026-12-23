import * as T from 'three'
import RAPIER from '@dimforge/rapier3d-compat'
import type { IslandModels } from './models'
import type { ResidentTelemetry } from './island'
import { expressions } from './expressions'
import { articulateLeg, footstep } from './stride'
import { ResidentLife } from './residentLife'
import { createResidentRig } from './residentPhysics'
import { createResidentWander } from './residentWander'

export const residentSpecs = [
  { id: 'momo', name: 'MOMO', kind: '邮差机器人', shape: 'robot', x: 0, z: 16, color: '#81dbc5' },
  { id: 'foxy', name: '橘子', kind: '赤狐', shape: 'fox', x: 19.4, z: 4, color: '#ea9467' },
  { id: 'puddle', name: '泡泡', kind: '小鸭', shape: 'duck', x: -18, z: 10, color: '#ffe29b' },
  { id: 'capy', name: '慢慢', kind: '水豚', shape: 'capy', x: -40, z: -15, color: '#bf9c77' },
  { id: 'bunny', name: '棉花', kind: '露营兔', shape: 'rabbit', x: 32, z: 36, color: '#f4e9ce' },
  { id: 'bolt', name: 'BOLT', kind: '港口机器人', shape: 'robot', x: 40, z: -8, color: '#a6bafa' },
  { id: 'miso', name: '米酥', kind: '观景猫', shape: 'cat', x: -10, z: -36, color: '#e9b771' },
  { id: 'shio', name: '小汐', kind: '旅行画师', shape: 'artist', x: -33, z: 1, color: '#f4a755' },
  { id: 'kai', name: '阿屿', kind: '灯塔守望员', shape: 'keeper', x: 40, z: 22, color: '#5492ca' },
] as const

export function buildResidents(
  scene: T.Scene,
  models: IslandModels,
  world: RAPIER.World,
  vehicle: RAPIER.RigidBody,
) {
  const { mesh, mat } = models
  const barGeometry = new T.PlaneGeometry(1.9, 0.14)
  const ink = new T.MeshBasicMaterial({ color: '#21373d' })
  const green = new T.MeshBasicMaterial({ color: '#81dbc5' })
  const red = new T.MeshBasicMaterial({ color: '#ff9580' })
  const shade = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    vertexShader: `
      varying vec2 at;
      void main(){
        at=uv*2.-1.;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }
    `,
    fragmentShader: `
      varying vec2 at;
      void main(){
        gl_FragColor=vec4(.013,.024,.039,.485*(1.-smoothstep(.0,.91,dot(at,at))));
        #include <colorspace_fragment>
      }
    `,
  })
  const footprint = new T.PlaneGeometry(1.91, 1.68).rotateX(-Math.PI / 2)
  const footShadow = new T.PlaneGeometry(0.665, 0.89).rotateX(-Math.PI / 2)
  const actors = residentSpecs.map((spec, index) => {
    const root = new T.Group()
    scene.add(root)
    const figure = new T.Group()
    const contact = new T.Mesh(footprint, shade)
    contact.position.y = 0.034
    root.add(contact, figure)
    const robotic = spec.shape === 'robot'
    const meshes = models.actors.get(spec.id)!
    const skin = meshes[0].material
    const face = expressions(index)
    face.apply(skin)
    const depth = new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking })
    face.apply(depth)
    for (const m of meshes) m.customDepthMaterial = depth
    const rank = (part: string) =>
      part === 'torso' ? 0 : part === 'head' ? 1 : part.startsWith('arm') ? 2 : 3
    const legs: T.Group[] = []
    let height = 0
    // The torso must be first for the physics rig. Preserve the two diagonals
    // of the quadruped trot independently of glTF export order.
    const visualParts = meshes
      .sort((a, b) => {
        const left = a.userData.joint,
          right = b.userData.joint
        return rank(left) - rank(right) || left.localeCompare(right)
      })
      .map((item) => {
        const group = new T.Group()
        const name: string = item.userData.joint
        const pivot = new T.Vector3().fromArray(item.userData.pivot)
        group.name = name
        group.position.copy(pivot)
        item.position.set(0, 0, 0)
        group.add(item)
        figure.add(group)
        const bounds = new T.Box3().setFromObject(group)
        height = Math.max(height, bounds.max.y)
        const center = bounds.getCenter(new T.Vector3())
        const half = bounds.getSize(new T.Vector3()).multiplyScalar(0.5).addScalar(0.008)
        const leg = name.startsWith('leg')
        const legIndex = legs.length
        if (leg) legs.push(group)
        const bones = leg ? articulateLeg(item, pivot, pivot.z > 0) : null
        const shadow = leg ? new T.Mesh(footShadow, shade) : null
        if (shadow) root.add(shadow)
        return {
          group,
          center,
          half,
          pivot,
          restRotation: group.quaternion.clone(),
          name,
          bones,
          shadow,
          legIndex,
          anchor: pivot,
          hinge: leg,
        }
      })
    const rig = createResidentRig(world, visualParts, spec.x, spec.z, index)
    const stars = new T.Group()
    stars.position.y = 2.2
    figure.add(stars)
    for (let i = 0; i < 3; i++) {
      const a = (i * Math.PI * 2) / 3
      mesh(
        new T.OctahedronGeometry(0.14),
        mat('#ffbd69'),
        [Math.cos(a) * 0.8, 0.15, Math.sin(a) * 0.8],
        stars,
      )
    }
    const labelCanvas = document.createElement('canvas')
    labelCanvas.width = 384
    labelCanvas.height = 80
    const context = labelCanvas.getContext('2d')!
    const texture = new T.CanvasTexture(labelCanvas)
    texture.colorSpace = T.SRGBColorSpace
    models.textures.push(texture)
    const labelMaterial = new T.SpriteMaterial({ map: texture, depthTest: false })
    const label = new T.Sprite(labelMaterial)
    label.scale.set(2.8, 0.58, 1)
    const hpGroup = new T.Group()
    scene.add(hpGroup)
    label.position.y = 0.46
    hpGroup.add(label)
    const back = new T.Mesh(barGeometry, ink)
    hpGroup.add(back)
    const fill = new T.Mesh(barGeometry, green)
    fill.position.z = 0.01
    hpGroup.add(fill)
    return {
      spec,
      index,
      root,
      contact,
      figure,
      legs,
      stride:
        legs.length === 4
          ? 0.688
          : robotic
            ? 0.948
            : spec.shape === 'artist' || spec.shape === 'keeper'
              ? 1.034
              : 0.615,
      skin,
      face,
      stars,
      hpGroup,
      fill,
      context,
      texture,
      rig,
      visualParts,
      height,
      wander: createResidentWander(
        spec,
        index * 971,
        spec.shape === 'capy' ? 0.72 : robotic ? 1.05 : 1.25,
      ),
      activity: 'wandering' as 'wandering' | 'resting',
      gait: {
        phase: index * 1.7,
        weight: 0,
        lastTime: 0,
        x: spec.x as number,
        z: spec.z as number,
        sampleTime: 0,
        sampleDistance: 0,
        speed: 0,
      },
      life: new ResidentLife(),
      paintedHp: -1,
    }
  })
  const byCollider = new Map(
    actors.flatMap((a) =>
      [...a.rig.standingColliders, ...a.rig.parts.map((p) => p.collider)].map(
        (c) => [c.handle, a] as const,
      ),
    ),
  )
  let hits = 0,
    lastHit: { name: string; damage: number; hp: number; at: number } | null = null
  const step = (now: number) => {
    actors.forEach((a) => {
      if (a.rig.tryStand(now)) a.life.tick(now)
      if (a.rig.motion === 'ragdoll') {
        a.wander.reset()
        return
      }
      const command = a.wander.update(a.rig.position(), now, a.rig.pathClear)
      a.activity = command.activity
      a.rig.walk(new T.Vector3(command.target.x, 0, command.target.z), now, command.speed)
    })
  }
  const collisions = (queue: RAPIER.EventQueue, velocity: RAPIER.Vector, now: number) => {
    const car = new Set(
      Array.from({ length: vehicle.numColliders() }, (_, i) => vehicle.collider(i).handle),
    )
    queue.drainCollisionEvents((first, second, started) => {
      if (!started) return
      const actor = car.has(first)
        ? byCollider.get(second)
        : car.has(second)
          ? byCollider.get(first)
          : undefined
      if (!actor) return
      const damage = actor.life.impact(Math.hypot(velocity.x, velocity.z), now)
      if (damage === null) return
      actor.rig.hit(velocity, now, actor.life.recoveringUntil)
      hits++
      lastHit = { name: actor.spec.name, damage, hp: actor.life.hp, at: now }
    })
  }
  const animate = (
    now: number,
    camera: T.Camera,
    overview: boolean,
    reduced: boolean,
    photo: boolean,
  ) => {
    const car = vehicle.translation()
    actors.forEach((a) => {
      const p = a.rig.position(),
        asleep = a.life.hp === 0,
        recent = now - a.life.lastImpact
      const upright = a.rig.motion === 'walking'
      a.contact.visible = upright && p.y < 0.229
      a.root.position.set(upright ? p.x : 0, upright ? p.y : 0, upright ? p.z : 0)
      const q = a.rig.standing.rotation()
      a.root.quaternion.set(
        upright ? q.x : 0,
        upright ? q.y : 0,
        upright ? q.z : 0,
        upright ? q.w : 1,
      )
      const cos = 1 - 2 * q.y * q.y,
        sin = 2 * q.w * q.y
      const poses = upright ? [] : a.rig.poses(now)
      const dt = Math.max(0, Math.min(0.1, now - a.gait.lastTime))
      const travelled = Math.hypot(p.x - a.gait.x, p.z - a.gait.z)
      // Rendering can outpace the physics clock. Sample across several ticks
      // so intervening render frames do not incorrectly stop the footsteps.
      a.gait.sampleTime += dt
      if (upright && travelled < 0.35) a.gait.sampleDistance += travelled
      if (a.gait.sampleTime >= 0.1) {
        a.gait.speed = a.gait.sampleDistance / a.gait.sampleTime
        a.gait.sampleDistance = 0
        a.gait.sampleTime = 0
      }
      a.gait.x = p.x
      a.gait.z = p.z
      a.gait.lastTime = now
      a.gait.weight = T.MathUtils.lerp(
        a.gait.weight,
        upright ? Math.min(a.gait.speed / 0.45, 1) : 0,
        Math.min(1, dt * 10),
      )
      if (upright && travelled < 0.35) a.gait.phase += (travelled * Math.PI * 2) / a.stride
      const weight = reduced ? 0 : a.gait.weight
      a.figure.position.y = upright ? -0.024 * weight * (1 + Math.cos(a.gait.phase * 2)) : 0
      a.visualParts.forEach((part, i) => {
        if (upright) {
          part.group.position.copy(part.pivot)
          part.group.quaternion.copy(part.restRotation)
          if (part.bones && part.shadow) {
            const index = part.legIndex
            const diagonal = a.legs.length === 4 ? Number(index === 1 || index === 2) : index
            const step = footstep(a.gait.phase + diagonal * Math.PI, a.stride, weight)
            const { x, z } = part.pivot
            // Resolve the sole and toe against the painted surface independently of
            // the larger physics floor. A ramp or a fall still moves the whole rig.
            const px = p.x + x * cos + (z + step.forward) * sin
            const pz = p.z - x * sin + (z + step.forward) * cos
            const level = Math.max(
              models.floorHeight(px, pz),
              models.floorHeight(px + sin * 0.229, pz + cos * 0.229),
              models.floorHeight(px - sin * 0.139, pz - cos * 0.139),
            )
            const floor = T.MathUtils.clamp(level - p.y, -0.093, 0.161) + 0.004
            part.bones.pose(step.forward, step.lift + floor - a.figure.position.y)
            part.shadow.visible = a.contact.visible
            part.shadow.position.set(x, floor + 0.004, z + step.forward + 0.048)
            part.shadow.scale.setScalar(0.977 - step.lift * 2.61)
          }
          if (!reduced && part.name.startsWith('arm')) {
            part.group.rotation.x =
              Math.cos(a.gait.phase + (part.pivot.x < 0 ? 0 : Math.PI)) * 0.392 * weight
          }
          if (!reduced && part.name === 'torso')
            part.group.rotation.z = Math.sin(a.gait.phase) * 0.035 * a.gait.weight
          if (!reduced && part.name === 'head') {
            const idle = 1 - a.gait.weight
            part.group.rotation.x =
              Math.sin(a.gait.phase * 2) * 0.046 * a.gait.weight +
              Math.sin(now * 1.53 + a.index) * 0.04 * idle
            part.group.rotation.y = Math.sin(now * 1.17 + a.index * 2.7) * (0.042 + idle * 0.28)
            part.group.position.y += 0.023 * Math.sin(now * 2.18 + a.index) * idle
          }
        } else {
          part.bones?.rest()
          if (part.shadow) part.shadow.visible = false
          const pose = poses[i]!
          const offset = part.center.clone().sub(part.pivot).applyQuaternion(pose.rotation)
          part.group.position.copy(pose.position).sub(offset)
          part.group.quaternion.copy(pose.rotation).multiply(part.restRotation)
        }
      })
      a.stars.position.set(
        upright ? 0 : p.x,
        upright ? a.height + 0.23 : p.y + 1.3,
        upright ? 0 : p.z,
      )
      a.stars.visible = asleep || recent < 0.7
      a.stars.rotation.y = now * 2
      a.face.update(now, reduced || !upright, 1 - a.gait.weight)
      a.skin.emissive.set('#ff7968')
      a.skin.emissiveIntensity = recent < 0.45 ? (1 - recent / 0.45) * 0.6 : 0
      a.hpGroup.position.set(p.x, p.y + (upright ? a.height + 0.77 : 1.5), p.z)
      a.hpGroup.quaternion.copy(camera.quaternion)
      a.hpGroup.visible =
        !photo && (overview ? a.life.hp < 100 : Math.hypot(p.x - car.x, p.z - car.z) < 23)
      a.fill.scale.x = a.life.hp / 100
      a.fill.position.x = -(1 - a.life.hp / 100) * 0.95
      a.fill.material = a.life.hp < 35 ? red : green
      if (a.paintedHp !== a.life.hp) {
        a.context.clearRect(0, 0, 384, 80)
        a.context.fillStyle = '#fff4da'
        a.context.beginPath()
        a.context.roundRect(0, 0, 384, 80, 24)
        a.context.fill()
        a.context.fillStyle = '#21373d'
        a.context.font = "700 30px 'Zen Maru Gothic',sans-serif"
        a.context.textAlign = 'center'
        a.context.fillText(`${a.spec.name}  ${a.life.hp}/100${asleep ? ' · Zz' : ''}`, 192, 50)
        a.texture.needsUpdate = true
        a.paintedHp = a.life.hp
      }
    })
  }
  const telemetry = (now: number) => ({
    residents: actors.map((a) => ({
      id: a.spec.id,
      name: a.spec.name,
      kind: a.spec.kind,
      x: a.rig.position().x,
      z: a.rig.position().z,
      hp: a.life.hp,
      recovering: a.life.hp === 0,
      motion: a.rig.motion,
      activity: a.rig.motion === 'walking' ? a.activity : a.rig.motion,
      gaitPhase: a.gait.phase,
      legAngles: a.legs.map((leg) => leg.rotation.x),
      bodyParts: a.rig.parts.length,
      jointError: a.rig.jointError(),
      tilt:
        a.rig.motion === 'ragdoll'
          ? Math.acos(
              T.MathUtils.clamp(
                new T.Vector3(0, 1, 0).applyQuaternion(a.rig.poses(now)[0]!.rotation).y,
                -1,
                1,
              ),
            )
          : 0,
      physicalParts:
        a.rig.motion === 'ragdoll'
          ? a.rig.parts.filter((part) => part.body.isEnabled() && part.collider.isEnabled()).length
          : a.rig.standingColliders.filter((c) => c.isEnabled()).length,
    })) as ResidentTelemetry[],
    hits,
    lastHit:
      lastHit && now - lastHit.at < 2
        ? { name: lastHit.name, damage: lastHit.damage, hp: lastHit.hp }
        : null,
  })
  const dispose = () => {
    for (const actor of actors) for (const part of actor.visualParts) part.bones?.dispose()
    red.dispose()
    green.dispose()
    ink.dispose()
    barGeometry.dispose()
  }
  const follow = (id: string, focus: T.Vector3) => {
    const actor = actors.find((a) => a.spec.id === id)!
    const p = actor.rig.position()
    const q = actor.rig.standing.rotation()
    const upright = actor.rig.motion === 'walking'
    focus.set(p.x, p.y + (upright ? actor.height * 0.411 : 0.38), p.z)
    return { yaw: 2 * Math.atan2(q.y, q.w), height: actor.height }
  }
  return { step, collisions, animate, telemetry, dispose, follow }
}
