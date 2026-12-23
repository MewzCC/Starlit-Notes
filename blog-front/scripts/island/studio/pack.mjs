// Offline encoder for the static, single-primitive meshes exported in pipeline.py.
// Keep metrical positions and artist-authored linear vertex colours. In particular,
// UV0 is signed simulation data, so it must never be clamped to a texture atlas.
import { readFileSync, writeFileSync } from 'node:fs'
import { Buffer } from 'node:buffer'
import { argv, stdout } from 'node:process'
import { MeshoptEncoder as encoder } from 'meshoptimizer/encoder'

await encoder.ready
const [source, target] = argv.slice(2)
const raw = readFileSync(source)
const length = raw.readUInt32LE(12)
const doc = JSON.parse(raw.toString('utf8', 20, 20 + length))
const dataStart = 28 + length
const pad4 = (n) => (n + 3) & ~3
const ext = 'EXT_meshopt_compression'
const chunks = []
let packedSize = 0,
  plainSize = 0
const semantics = new Map()
for (const mesh of doc.meshes) {
  for (const p of mesh.primitives) {
    for (const [key, index] of Object.entries({ ...p.attributes, indices: p.indices }))
      semantics.set(index, key)
  }
}
const views = []
for (const [i, accessor] of doc.accessors.entries()) {
  const view = doc.bufferViews[accessor.bufferView]
  const key = semantics.get(i)
  if (!key || view.byteStride || view.extensions || accessor.byteOffset || view.buffer !== 0)
    throw Error('Expected packed uncompressed Blender data for ' + key)
  const count = accessor.count
  let stride = view.byteLength / count
  const offset = dataStart + (view.byteOffset || 0)
  let bytes = raw.subarray(offset, offset + view.byteLength)
  const index = key === 'indices'
  const mode = index ? 'TRIANGLES' : 'ATTRIBUTES'
  let filter = 'NONE'
  if (key === 'NORMAL') {
    // Octahedral encoding saves bandwidth and preserves unit normals on the curved surfaces.
    const xyz = new Float32Array(raw.buffer, raw.byteOffset + offset, count * 3)
    const xyzw = new Float32Array(count * 4)
    for (let j = 0; j < count; j++) for (let k = 0; k < 3; k++) xyzw[j * 4 + k] = xyz[j * 3 + k]
    bytes = encoder.encodeFilterOct(xyzw, count, 4, 8)
    accessor.componentType = 5120
    accessor.normalized = true
    filter = 'OCTAHEDRAL'
    stride = 4
  } else if (key === 'POSITION' || key === 'TEXCOORD_0') {
    const floats = new Float32Array(raw.buffer, raw.byteOffset + offset, view.byteLength / 4)
    bytes = encoder.encodeFilterExp(
      floats,
      count,
      stride,
      key === 'POSITION' ? 20 : 17,
      'SharedComponent',
    )
    filter = 'EXPONENTIAL'
  }
  const packed = encoder.encodeGltfBuffer(bytes, count, stride, mode, 0)
  const info = {
    buffer: 0,
    byteOffset: packedSize,
    byteLength: packed.byteLength,
    byteStride: stride,
    count,
    mode,
    filter,
  }
  chunks.push(packed, Buffer.alloc(pad4(packed.length) - packed.length))
  accessor.bufferView = views.length
  views.push({
    buffer: 1,
    byteOffset: plainSize,
    byteLength: bytes.byteLength,
    target: view.target,
    byteStride: index ? undefined : stride,
    extensions: { [ext]: info },
  })
  packedSize += pad4(packed.length)
  plainSize += pad4(bytes.byteLength)
}
doc.bufferViews = views
doc.extensionsUsed = [ext, 'KHR_mesh_quantization']
doc.extensionsRequired = [...doc.extensionsUsed]
doc.buffers = [
  { byteLength: packedSize },
  { byteLength: plainSize, extensions: { [ext]: { fallback: true } } },
]
const json = Buffer.from(JSON.stringify(doc))
const size = 28 + pad4(json.length) + packedSize
const header = Buffer.alloc(20)
header.write('glTF')
header.writeUInt32LE(2, 4)
header.writeUInt32LE(size, 8)
header.writeUInt32LE(pad4(json.length), 12)
header.write('JSON', 16)
const bin = Buffer.alloc(8)
bin.writeUInt32LE(packedSize, 0)
bin.write('BIN', 4)
writeFileSync(
  target,
  Buffer.concat([header, json, Buffer.alloc(pad4(json.length) - json.length, 32), bin, ...chunks]),
)
stdout.write(target + ' ' + size + ' bytes\n')
