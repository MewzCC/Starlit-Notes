import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { takeModel } from '../../utils/media'
import type { Decoration } from '../../api/island'

function prepare(root: T.Group, layer: number) {
  const group = new T.Group()
  const batches = new Map<T.BufferGeometry, T.Mesh[]>()
  const animated: T.Mesh[] = []
  const paint = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.66 })
  const light = new T.MeshBasicMaterial({ vertexColors: true, toneMapped: false })
  paint.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <emissivemap_fragment>',
      '#include <emissivemap_fragment>\ntotalEmissiveRadiance+=diffuseColor.rgb*.29;',
    )
  }
  root.updateMatrixWorld(true)
  root.traverse((item) => {
    if (!(item instanceof T.Mesh)) return
    item.material.dispose()
    const { burst, santa, fall, rise, finish } = item.userData
    item.material = finish === 'light' ? light : paint
    item.layers.set(layer)
    if (burst || santa || fall || rise) animated.push(item)
    else {
      const batch = batches.get(item.geometry) ?? []
      batch.push(item)
      batches.set(item.geometry, batch)
    }
  })
  for (const [geometry, items] of batches) {
    const batch = new T.InstancedMesh(geometry, items[0].material, items.length)
    items.forEach((item, i) => batch.setMatrixAt(i, item.matrixWorld))
    batch.layers.set(layer)
    group.add(batch)
  }
  group.add(...animated)
  let time = 0
  return {
    group,
    animate(dt: number) {
      time += dt
      for (const item of animated) {
        const { burst, santa, fall, rise } = item.userData
        if (burst) {
          const t = (time * 0.32 + burst * 0.25) % 1
          item.scale.setScalar(0.04 + Math.sin(t * 1.57) * Math.min(1, (1 - t) * 6))
          item.rotation.y = t * 0.45
        } else if (santa) {
          const x = ((time + 4) % 28) * 12 - 78
          item.visible = x < 86
          item.position.set(x, 24 + 3 * Math.sin(time * 1.3), -x * 0.52 + 6)
          item.rotation.y = 0.48
        } else if (fall) {
          item.position.y = 24 - ((time * (2.7 + fall * 0.36) + fall * 16) % 48)
          item.position.x = 3 * Math.sin(time * 0.7 + fall)
        } else if (rise) {
          item.position.y = ((time * 1.45 + rise * 12) % 36) - 10
        }
      }
    },
  }
}

export function festivalModels(scene: T.Scene, layer: number) {
  const cache = new Map<Decoration, ReturnType<typeof prepare>>()
  const pending = new Set<Decoration>()
  let disposed = false
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  async function load(key: Decoration) {
    pending.add(key)
    try {
      const bytes = await takeModel('/assets/island/' + key + '.glb')
      if (disposed) return
      const model = await loader.parseAsync(bytes, '')
      if (disposed) return
      const result = prepare(model.scene, layer)
      result.group.visible = false
      cache.set(key, result)
      scene.add(result.group)
    } catch (error) {
      console.warn('海岛节日模型暂不可用', error)
      setTimeout(() => pending.delete(key), 30000)
    }
  }
  return {
    dispose() {
      disposed = true
    },
    update(key: Decoration | undefined, visible: boolean, dt: number) {
      if (key && !pending.has(key)) void load(key)
      for (const [id, model] of cache) {
        model.group.visible = visible && id === key
        if (model.group.visible) model.animate(dt)
      }
    },
  }
}
