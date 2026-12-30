import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { islandModel, stationModel, parseModel } from '../../utils/media'
import { arrivalPose, buildPlanet } from './journey'
import { frameApproach, planetScale } from './planetSpace'
import type { EngineOptions } from './engine'

export type Stage = {
  renderer: T.WebGLRenderer
  scene: T.Scene
  camera: T.PerspectiveCamera
  planet?: ReturnType<typeof buildPlanet>
  orbitTime: number
}

// Draw the actual orbital scene while the island mesh and physics are loading.
// Hand the same camera, scene and WebGL context to the driving engine.
export async function createIslandEngine(
  canvas: HTMLCanvasElement,
  options: EngineOptions,
  signal: AbortSignal,
) {
  signal.throwIfAborted()
  const renderer = new T.WebGLRenderer({
    canvas,
    antialias: true,
    powerPreference: 'high-performance',
  })
  renderer.outputColorSpace = T.SRGBColorSpace
  renderer.toneMapping = T.ACESFilmicToneMapping
  const scene = new T.Scene()
  scene.background = new T.Color('#050e21')
  const camera = new T.PerspectiveCamera(40, 1, 8, 4200)
  scene.add(camera)
  const stage: Stage = { renderer, scene, camera, orbitTime: 0 }
  let frame = 0
  let released = false
  const release = () => {
    if (released) return
    released = true
    cancelAnimationFrame(frame)
    disposeStage(stage)
  }
  signal.addEventListener('abort', release, { once: true })
  try {
    const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
    const parse = (path: string) =>
      parseModel(path, (bytes, url) => {
        signal.throwIfAborted()
        return loader.parseAsync(bytes, url.slice(0, url.lastIndexOf('/') + 1))
      })
    if (!options.shouldSkip()) {
      const planet = (stage.planet = buildPlanet(scene))
      void parse(stationModel)
        .then(({ scene: probe }) => {
          if (!released && !signal.aborted) planet.attachProbe(probe)
        })
        .catch(() => {
          /* The satellite is optional. */
        })
      const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
      let previous = performance.now()
      let viewportWidth = 0,
        viewportHeight = 0
      const draw = (now: number) => {
        if (released || options.shouldSkip()) return
        if (!reduced) frame = requestAnimationFrame(draw)
        if (now !== previous && now - previous < 1000 / 18) return
        stage.orbitTime += (now - previous) / 1000
        previous = now
        const width = canvas.clientWidth || 1,
          height = canvas.clientHeight || 1
        if (viewportWidth !== width || viewportHeight !== height) {
          viewportWidth = width
          viewportHeight = height
          renderer.setPixelRatio(Math.min(1, 1024 / Math.max(width, height)))
          renderer.setSize(width, height, false)
          camera.aspect = width / height
          const scale = planetScale(camera.aspect)
          camera.far = 4200 * scale
          frameApproach(camera, 0)
          const pose = arrivalPose(0, new T.Vector3(), new T.Vector3(), camera.aspect)
          camera.position.copy(pose.position)
          camera.lookAt(pose.focus)
          // The ocean shader also uses fog uniforms for the distant horizon.
          const distance = camera.position.length()
          scene.fog = new T.Fog('#050e21', distance + 50 + scale * 45, distance + 180 + scale * 315)
        }
        planet.animate(0, stage.orbitTime, camera.aspect, options.getSettings().dark ? 1 : 0)
        renderer.render(scene, camera)
      }
      draw(previous)
      performance.mark('island:orbit')
      options.onOrbit()
    } else {
      window.islandDownloads?.delete(stationModel)
    }
    const engine = import('./engine').then(async (module) => {
      signal.throwIfAborted()
      await module.preparePhysics()
      return module
    })
    const [world, master] = await Promise.all([engine, parse(islandModel)])
    signal.throwIfAborted()
    cancelAnimationFrame(frame)
    performance.mark('island:decoded')
    const controller = world.activateIsland(canvas, options, stage, master.scene)
    signal.removeEventListener('abort', release)
    return controller
  } catch (error) {
    signal.removeEventListener('abort', release)
    release()
    throw error
  }
}

export function disposeStage({ scene, camera, renderer, planet }: Stage) {
  scene.remove(camera)
  const geometries = new Set<T.BufferGeometry>(),
    materials = new Set<T.Material>()
  scene.traverse((o) => {
    if (o instanceof T.Mesh || o instanceof T.Points || o instanceof T.Line)
      geometries.add(o.geometry)
    if (o instanceof T.InstancedMesh) o.dispose()
    if (o instanceof T.Mesh && o.customDepthMaterial) materials.add(o.customDepthMaterial)
    if (
      o instanceof T.Mesh ||
      o instanceof T.Points ||
      o instanceof T.Sprite ||
      o instanceof T.Line
    ) {
      ;(Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => materials.add(m))
    }
  })
  geometries.forEach((g) => g.dispose())
  materials.forEach((m) => m.dispose())
  planet?.noise.dispose()
  renderer.resetState()
  renderer.dispose()
  if (!renderer.domElement.isConnected) renderer.forceContextLoss()
}
