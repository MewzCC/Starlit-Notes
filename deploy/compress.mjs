// Keep original filenames/extensions so stock nginx can serve the right MIME type.
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { brotliCompressSync, constants, gzipSync } from 'node:zlib'

const dist = process.argv[2] || 'dist'
for (const name of readdirSync(join(dist, 'assets'), { recursive: true })) {
  if (!/\.(js|css|glb)$/.test(name)) continue
  const input = readFileSync(join(dist, 'assets', name))
  if (input.length < 1024) continue
  const br = brotliCompressSync(input, { params: { [constants.BROTLI_PARAM_QUALITY]: 6 } })
  for (const [encoding, data] of [['br', br], ['gzip', gzipSync(input)]]) {
    if (data.length >= input.length * 0.97) continue
    const path = join(dist, '_encoded', encoding, 'assets', name)
    mkdirSync(dirname(path), { recursive: true })
    writeFileSync(path, data)
  }
}
