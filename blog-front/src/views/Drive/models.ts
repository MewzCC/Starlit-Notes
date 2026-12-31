import * as T from 'three'
import { travelStops, tokens } from './island'
import { buildMailbox } from './mailbox'
import { createTide } from './coast'
import { createFooting } from './footing'
import { buildGroundLight, type Lamp } from './groundLight'
import { buildLanterns } from './lanterns'
import { buildWakes, trackPod } from './marine'
import { islandWeather, buildMotes, buildSpray } from './environment'
import type { SolarState } from './dayCycle'

export type SolidPart = {
  x: number
  y: number
  z: number
  w: number
  h: number
  d: number
  rotation?: number
  shape?: 'cylinder' | 'cone' | 'road' | 'ball'
  topRadius?: number
}
export type Solid = SolidPart & {
  dynamic?: boolean
  mass?: number
  parts?: SolidPart[]
  mesh?: T.Object3D
}
export type IslandModels = ReturnType<typeof buildIsland>
export const trafficConeParts: SolidPart[] = [
  { x: 0, y: 0.06, z: 0, w: 0.9, h: 0.12, d: 0.9, shape: 'cylinder' },
  { x: 0, y: 0.65, z: 0, w: 0.7, h: 1.1, d: 0.7, shape: 'cone' },
  { x: 0, y: 0.6, z: 0, w: 0.4, h: 0.18, d: 0.4, shape: 'cylinder' },
]

type Painted = T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>
type Fixture = Solid & { node?: string }

// Repeated trees, hedges and tufts stay editable as linked objects in Blender.
// Collapse them to one GPU instanced draw per variant on the web.
function instanced(scene: T.Group, batches: Map<string, Painted[]>) {
  const matrix = new T.Matrix4()
  for (const [key, items] of batches) {
    const first = items[0]
    const mesh = new T.InstancedMesh(first.geometry, first.material, items.length)
    mesh.name = key
    items.forEach((item, i) => {
      mesh.setMatrixAt(i, matrix.compose(item.position, item.quaternion, item.scale))
      item.removeFromParent()
    })
    mesh.customDepthMaterial = first.customDepthMaterial
    mesh.castShadow = first.castShadow
    mesh.receiveShadow = true
    mesh.computeBoundingSphere()
    scene.add(mesh)
  }
}

function buildBeacon(scene: T.Scene) {
  const beacon = new T.Group()
  beacon.position.set(-25, 12, -23)
  scene.add(beacon)
  const material = new T.ShaderMaterial({
    side: T.BackSide,
    depthWrite: false,
    transparent: true,
    blending: T.AdditiveBlending,
    uniforms: { power: { value: 0 } },
    vertexShader: `
      varying float fade;
      void main(){
        fade=uv.y;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader: `
      varying float fade;
      uniform float power;
      void main(){
        gl_FragColor=vec4(1.,.762,.377,pow(fade,1.6)*.365*power);
        #include <colorspace_fragment>
      }`,
  })
  const beam = new T.Mesh(new T.ConeGeometry(6.3, 39, 32, 1, true), material)
  beam.position.set(0, -1.96, 19.4)
  beam.rotation.x = -Math.PI / 2 + 0.101
  const lamp = new T.SpotLight('#ffdc9c', 0, 65, 0.187, 0.612, 1.39)
  lamp.target.position.set(0, -3.2, 31)
  beacon.add(beam, lamp, lamp.target)
  return {
    lamp,
    beacon,
    update: (seconds: number, night: number) => {
      beacon.rotation.y = seconds * 0.31
      beam.visible = night > 0.015
      material.uniforms.power.value = night
      lamp.intensity = night * 83
    },
  }
}

export function buildIsland(scene: T.Scene, master: T.Group) {
  const ground = buildGroundLight()
  const footing = createFooting()
  const weather = islandWeather(ground.map)
  const tide = createTide(ground.map)
  const lanterns = buildLanterns()
  const textures: T.Texture[] = [ground.map]
  const actors = new Map<string, Painted[]>()
  const van = new Map<string, Painted>()
  const plants = new Map<string, Painted[]>()
  const floating: { item: Painted; heading: number; base: number }[] = []
  const gulls: Painted[] = [],
    fires: Painted[] = [],
    dolphins: Painted[] = []
  const blossom: T.Vector3[] = []
  const paints = new Map<string, T.MeshStandardMaterial>()
  const shared = new Set<T.Material>()
  const nodes = new Map<string, Painted>()
  const surface = (key: string, finish: string) => {
    if (!paints.has(key)) paints.set(key, weather.surface(finish))
    return paints.get(key)!
  }
  let landmarkCount = 0
  master.traverse((node) => {
    if (!(node instanceof T.Mesh)) return
    nodes.set(node.name, node)
    const { finish, station, resident, instance, vehicle, afloat, seabird } = node.userData
    if (station) landmarkCount++
    if (finish === 'grass' || finish === 'street') footing.paint(node.geometry)
    shared.add(node.material)
    if (finish === 'water' || finish === 'pond') {
      node.material = finish === 'water' ? tide.material : tide.pond
      node.receiveShadow = true
      return
    }
    const key =
      resident ||
      (vehicle === 'lights'
        ? 'headlamps'
        : vehicle === 'windows'
          ? 'windscreen'
          : vehicle
            ? 'van'
            : finish)
    node.material = surface(key, vehicle === 'windows' ? 'windscreen' : vehicle ? 'car' : finish)
    node.castShadow = !['street', 'sand', 'grass', 'herb', 'flame', 'light', 'cascade'].includes(
      finish,
    )
    node.receiveShadow = true
    if (node.castShadow) node.customDepthMaterial = weather.shadows.get(finish)
    if (resident) {
      if (!actors.has(resident)) actors.set(resident, [])
      actors.get(resident)!.push(node)
    }
    if (vehicle) van.set(vehicle, node)
    if (instance) {
      if (!plants.has(instance)) plants.set(instance, [])
      plants.get(instance)!.push(node)
      if (instance === 'sakuraWood') blossom.push(node.position.clone())
    }
    if (afloat) {
      node.rotation.reorder('YXZ')
      floating.push({ item: node, heading: node.rotation.y, base: node.position.y })
    }
    if (seabird !== undefined) gulls.push(node)
    if (finish === 'dolphin') dolphins[node.userData.pod] = node
    if (finish === 'flame') fires.push(node)
  })
  shared.forEach((m) => m.dispose())
  instanced(master, plants)
  scene.add(master)
  const shore = nodes.get('Beaches')!.userData
  const solids: Solid[] = (JSON.parse(shore.fixtures) as Fixture[]).map((s) => {
    if (!s.node) return s
    const item = nodes.get(s.node)!
    item.name = item.userData.prop
    if (item.name === 'traffic-cone') s.parts = trafficConeParts
    return { ...s, mesh: item }
  })
  const mailbox = buildMailbox(scene)
  const { x, z } = mailbox.root.position
  const width = mailbox.root.scale.x * 1.62
  const height = mailbox.root.scale.y * 3.1
  solids.push({ x, z, y: height / 2, w: width, h: height, d: width, shape: 'cylinder' })
  const bulbs = JSON.parse(shore.lamps) as Lamp[]
  ground.bake(solids, bulbs, plants)
  for (const [x, y, z, size, color] of bulbs) lanterns.light(x, y, z, size, '#' + color)
  const lightUp = lanterns.finish(scene)
  const census = JSON.parse(shore.census) as Record<string, number>
  const orrery = nodes.get('Orrery')!
  const rotor = nodes.get('Rotor')!
  const beacon = buildBeacon(scene)
  const wakes = buildWakes(
    scene,
    floating.map((f) => f.item),
    dolphins,
  )
  const motes = buildMotes(scene, blossom)
  const spray = buildSpray(nodes.get('Cascade')!)
  const mesh = (
    geometry: T.BufferGeometry,
    material: T.Material,
    position: [number, number, number],
    parent: T.Object3D,
  ) => {
    const item = new T.Mesh(geometry, material)
    item.position.set(...position)
    parent.add(item)
    return item
  }
  const mat = (color: string) =>
    new T.MeshStandardMaterial({ color, roughness: 0.52, emissive: color, emissiveIntensity: 0.34 })
  const ring = new T.TorusGeometry(2.66, 0.061, 6, 56)
  const jewel = new T.OctahedronGeometry(0.41)
  const markers = travelStops.map((s) => {
    const pigment = mat(s.color)
    const rim = mesh(ring, pigment, [s.x, 0.184, s.z], scene)
    rim.rotation.x = Math.PI / 2
    const pin = mesh(jewel, pigment, [s.x, 5, s.z], scene)
    return { id: s.id, pin, rim }
  })
  const gold = mat('#ffc045')
  const tokenMeshes = tokens.map(([x, z]) => mesh(jewel, gold, [x, 1.54, z], scene))
  const glass = paints.get('glass')!
  const windows = paints.get('windscreen')!
  windows.emissive.set('#538aa8')
  const bulbsPaint = paints.get('light')!
  const headlights = paints.get('headlamps')!
  const fire = paints.get('flame')!
  glass.emissive.set('#ff8c29')
  bulbsPaint.emissive.set('#ffae33')
  fire.emissive.set('#ff6523')
  headlights.emissive.set('#ffe3a0')
  let seconds = 0
  const animate = (
    time: number,
    solar: SolarState,
    freeze: boolean,
    breeze: number,
    photo: boolean,
    visibility = 1,
  ) => {
    const { night } = solar
    const previous = seconds
    if (!freeze) seconds = time
    const dt = Math.min(0.1, seconds - previous)
    weather.update(seconds, breeze, night)
    tide.update(seconds, solar, breeze)
    motes(seconds, night, breeze)
    spray(seconds, breeze, solar.daylight)
    lightUp(night * visibility)
    glass.emissiveIntensity = 0.036 + night * 2.17
    windows.emissiveIntensity = 0.103 + 0.075 * night
    bulbsPaint.emissiveIntensity = 0.31 + night * 2.4
    headlights.emissiveIntensity = 0.052 + night * 1.61
    fire.emissiveIntensity = 1.06 + 0.25 * Math.sin(seconds * 6.97)
    beacon.update(seconds, night * visibility)
    orrery.rotation.y = seconds * 0.267
    rotor.rotation.z += dt * (0.738 + 0.124 * Math.sin(seconds * 0.486)) * breeze
    fires.forEach((item, i) => {
      item.scale.y = 1 + 0.161 * Math.sin(seconds * 7.3 + i)
      item.rotation.y = seconds * 1.42 + i
    })
    floating.forEach(({ item, heading, base }, i) => {
      const x = item.position.x,
        z = item.position.z
      const swell =
        0.09 * Math.sin(x * 0.18 - seconds * 1.35 + z * 0.1) +
        0.084 * Math.sin(z * 0.35 - seconds * 0.92)
      item.position.y = base + swell * (0.4 + 0.6 * breeze)
      item.rotation.set(
        0.035 * Math.cos(z * 0.35 - seconds * 0.92),
        heading + 0.073 * Math.sin(i + seconds * 0.244),
        Math.sin(i + seconds * 0.92) * 0.062 * (0.54 + breeze * 0.46),
        'YXZ',
      )
    })
    wakes(seconds, breeze, solar.daylight)
    gulls.forEach((g, i) => {
      const a = seconds * (0.086 + i * 0.0031) + i * 2.31
      const radius = 29 + (i % 4) * 10
      g.position.set(
        Math.cos(a) * radius,
        12 + 3 * Math.sin(i * 4) + 1.74 * Math.cos(2 * a),
        Math.sin(a) * radius,
      )
      g.rotation.set(0.074 * Math.sin(2 * a), -a, 0.167 * Math.cos(a * 4), 'YXZ')
    })
    markers.forEach(({ pin, rim }, i) => {
      pin.visible = rim.visible = !photo
      pin.position.y = 4.61 + Math.sin(seconds * 1.61 + i) * 0.276
      pin.rotation.y = seconds * 0.76
    })
    tokenMeshes.forEach((item, i) => {
      item.rotation.y = seconds * 1.47
      item.position.y = 1.62 + Math.sin(seconds * 2 + i) * 0.218
    })
  }
  return {
    solids,
    floorHeight: footing.at,
    actors,
    van,
    markers,
    mailbox,
    tokenMeshes,
    animate,
    mesh,
    mat,
    textures,
    festival: weather.festival,
    snow: weather.snow,
    rain: weather.rain,
    clearView: weather.clearView,
    setGlobe: tide.setGlobe,
    trackPod: (point: T.Vector3) => trackPod(point, seconds),
    motionTelemetry: () => ({
      podHeight: dolphins[0]?.position.y,
      ...census,
      ...weather.telemetry(),
      blender: shore.blender,
      landmarkCount,
      assets: nodes.size,
      plantBatches: plants.size,
      trees: census.pine + census.palm + census.orange + census.sakura,
      beacon: beacon.beacon.rotation.y,
      beaconLight: beacon.lamp.intensity,
      wing: Math.sin(seconds * 4.72 + gulls[0].position.x * 0.39) * 0.391,
      boat: floating[0].item.rotation.z,
      water: seconds,
      turbine: rotor.rotation.z,
    }),
  }
}

export function buildCar(scene: T.Scene, { van }: IslandModels) {
  const car = new T.Group()
  const body = new T.Group()
  scene.add(car)
  car.add(body)
  for (const part of ['body', 'windows', 'lights']) {
    const shell = van.get(part)!
    shell.position.set(0, 0, 0)
    body.add(shell)
  }
  const wheels: Painted[] = [],
    steering: T.Group[] = []
  for (let i = 0; i < 4; i++) {
    const tire = van.get('tire' + i)!
    const axle = new T.Group()
    axle.position.fromArray(tire.userData.pivot)
    tire.position.set(0, 0, 0)
    axle.add(tire)
    steering.push(axle)
    wheels.push(tire)
    car.add(axle)
  }
  const headlight = new T.SpotLight('#ffe6aa', 0, 19, 0.416, 0.58, 1.43)
  headlight.position.set(0, 0.742, 1.528)
  headlight.target.position.set(0, 0, 11.6)
  car.add(headlight, headlight.target)
  return { car, body, wheels, steering, headlight }
}
