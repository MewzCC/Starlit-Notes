// Exercise the same Meshopt decoder and GLTFLoader as the browser. No Blender
// installation or WebGL context is required on CI.
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { URL } from 'node:url'
import { stdout } from 'node:process'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'

const root = new URL('../../../public/assets/', import.meta.url)
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
const cast = ['bolt', 'bunny', 'capy', 'foxy', 'kai', 'miso', 'momo', 'puddle', 'shio']
const stops = [
  'about',
  'archive',
  'category',
  'guestbook',
  'home',
  'notes',
  'search',
  'tag',
  'work',
]

async function load(path) {
  const bytes = await readFile(new URL(path, root))
  const { scene } = await loader.parseAsync(
    bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
    '',
  )
  const checked = new Set()
  let triangles = 0
  for (const { name, geometry } of scene.children) {
    assert(geometry?.index, name)
    const { position, normal, color, uv } = geometry.attributes
    assert.equal(position.count, normal.count, name)
    assert.equal(position.count, color.count, name)
    if (uv) assert.equal(position.count, uv.count, name)
    triangles += geometry.index.count / 3
    if (checked.has(geometry)) continue
    checked.add(geometry)
    for (const source of [position, normal, color, uv].filter(Boolean)) {
      assert(
        (source.array ?? source.data.array).every(Number.isFinite),
        name + ' non-finite vertex data',
      )
    }
    assert(
      geometry.index.array.every((index) => index < position.count),
      name + ' bad index',
    )
    assert.equal(geometry.index.count % 3, 0, name)
    assert(!geometry.boundingBox.isEmpty(), name)
  }
  stdout.write(
    path +
      ' ' +
      JSON.stringify({
        bytes: bytes.length,
        objects: scene.children.length,
        geometries: checked.size,
        triangles,
      }) +
      '\n',
  )
  return scene
}

const world = await load('island/archipelago.glb')
const nodes = world.children
const shore = world.getObjectByName('Beaches').userData
const census = JSON.parse(shore.census)
assert.match(shore.blender, /^5\.3\./)
assert.equal(census.residents, cast.length)
assert.deepEqual(nodes.flatMap((o) => o.userData.station || []).sort(), stops)
for (const key of cast) {
  const actor = nodes.filter((o) => o.userData.resident === key)
  const joints = new Set(actor.map((o) => o.userData.joint))
  assert.equal(actor.length, 6, key)
  assert.equal(joints.size, 6, key)
  assert(joints.has('torso') && joints.has('head'), key)
  for (const {
    userData: { pivot },
  } of actor)
    assert(pivot.length === 3 && pivot.every(Number.isFinite), key)
}
assert.deepEqual(nodes.flatMap((o) => o.userData.vehicle || []).sort(), [
  'body',
  'lights',
  'tire0',
  'tire1',
  'tire2',
  'tire3',
  'windows',
])
const fixtures = JSON.parse(shore.fixtures)
for (const block of fixtures) {
  assert([block.x, block.y, block.z].every(Number.isFinite))
  assert([block.w, block.d, block.h].every((x) => Number.isFinite(x) && x > 0))
  if (block.dynamic) assert(block.mass > 0 && world.getObjectByName(block.node), block.node)
}
assert.equal(fixtures.filter((o) => o.dynamic).length, 20)
for (const [kind, amount] of Object.entries({
  canopy: census.pine + census.sakura + census.orange + census.palm,
  herb: census.grass + census.bushes + census.flowers,
  wing: 9,
  dolphin: 3,
  flag: 1,
  sail: 4,
  cascade: 1,
  water: 1,
})) {
  const batch = nodes.filter((o) => o.userData.finish === kind)
  assert.equal(batch.length, amount, kind)
  for (const geometry of new Set(batch.map((node) => node.geometry))) {
    const uv = geometry.attributes.uv
    let low = Infinity,
      high = -Infinity
    for (let i = 0; i < uv.count; i++) {
      low = Math.min(low, uv.getX(i))
      high = Math.max(high, uv.getX(i))
    }
    assert(high > low && high > 0, kind + ' lost animation data')
    if (kind === 'water') assert(low < 0 && high > 100, 'Shore distance has been clamped')
  }
}
for (const { geometry, name } of nodes.filter((o) => o.userData.joint === 'head')) {
  const uv = geometry.attributes.uv
  assert(uv, name)
  // Capy smiles with closed eyes. The leaf above them has a negative wind weight.
  const sleepy = name === 'capy_head'
  let animated = false
  for (let i = 0; i < uv.count; i++) if (sleepy ? uv.getX(i) < 0 : uv.getX(i) > 0.5) animated = true
  assert(animated, name + ' lost expression data')
}
for (const [path, folder, names] of [
  ['island/characters.glb', 'island/people', [...cast, 'van']],
  ['landmarks/exhibits.glb', 'landmarks', stops],
]) {
  const models = await load(path)
  assert.deepEqual(models.children.map((o) => o.name).sort(), names)
  for (const key of names) {
    const photo = await readFile(new URL(folder + '/' + key + '.webp', root))
    assert.equal(photo.toString('ascii', 8, 12), 'WEBP', key)
  }
}
stdout.write(
  `Verified ${fixtures.length} collision volumes, ${JSON.parse(shore.lamps).length} lights and ${cast.length} articulated residents.\n`,
)
