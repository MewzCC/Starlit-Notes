import { useEffect, useRef, useState } from 'react'
import * as T from 'three'
import { loadModel } from '../../utils/media'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { expressions } from './expressions'
import StationArt from './StationArt'
import type { StationId } from './island'

type Props = { label: string } & (
  | { id: StationId; character?: false }
  | { id: string; character: true }
)
type ExhibitController = { select: (id: string) => boolean; dispose: () => void }

// One transparent canvas for the entire collection, rendered only on demand.
function createExhibit(
  canvas: HTMLCanvasElement,
  onError: () => void,
  character: boolean,
): ExhibitController {
  delete canvas.dataset.loaded
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: true })
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio))
  renderer.outputColorSpace = T.SRGBColorSpace
  renderer.toneMapping = T.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.18
  const scene = new T.Scene()
  const camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 20)
  camera.position.set(0, 2.3, 6)
  camera.lookAt(0, 0, 0)
  const sunlight = new T.DirectionalLight(0xfff3d9, 2.8)
  sunlight.position.set(4, 6, 4)
  const fill = new T.HemisphereLight(0xf8feff, 0xffdfb5, 1.82)
  const podium = new T.Group()
  scene.add(sunlight, fill, podium)
  const baseRadius = character ? 0.82 : 1.18
  const plinth = new T.Mesh(
    new T.CylinderGeometry(baseRadius, baseRadius - 0.01, 0.14, 64),
    new T.MeshStandardMaterial({ color: '#3e8393', roughness: 0.6 }),
  )
  const top = new T.Mesh(
    new T.CylinderGeometry(baseRadius - 0.02, baseRadius - 0.01, 0.04, 64),
    new T.MeshStandardMaterial({ color: '#f3dbaa' }),
  )
  const paint = new T.MeshStandardMaterial({
    vertexColors: true,
    roughness: character ? 0.61 : 0.83,
    side: T.DoubleSide,
  })
  const face = expressions(0)
  if (character) face.apply(paint)
  let disposed = false,
    model: T.Mesh | undefined,
    selected: string | undefined,
    collection: T.Group | undefined
  let frame = 0,
    last = 0,
    intersecting = true,
    pointer: number | null = null,
    startAngle = 0,
    startX = 0,
    idleUntil = 0
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)')
  const draw = () => {
    if (disposed || !intersecting) return
    renderer.render(scene, camera)
  }
  const animate = (time: number) => {
    if (disposed || !intersecting || reduced.matches) return
    if (time - last > 32 && pointer === null && !document.hidden) {
      if (character) face.update(time / 1000, false)
      if (time > idleUntil)
        podium.rotation.y += Math.min(time - last, 50) * (character ? 0.000189 : 0.00029)
      last = time
      draw()
    }
    frame = requestAnimationFrame(animate)
  }
  const restart = () => {
    cancelAnimationFrame(frame)
    if (character && reduced.matches) face.update(0, true)
    draw()
    if (!reduced.matches && intersecting && !disposed) frame = requestAnimationFrame(animate)
  }
  const visibility = new IntersectionObserver((entries) => {
    intersecting = entries[0].isIntersecting
    restart()
  })
  visibility.observe(canvas)
  reduced.addEventListener('change', restart)
  const resize = new ResizeObserver(() => {
    const width = canvas.clientWidth,
      height = canvas.clientHeight
    if (!width || !height) return
    const ratio = width / height
    const half = Math.max(1.48, 1.48 / ratio)
    camera.left = -half * ratio
    camera.right = half * ratio
    camera.top = half
    camera.bottom = -half
    camera.updateProjectionMatrix()
    renderer.setSize(width, height, false)
    draw()
  })
  resize.observe(canvas)
  const select = (id: string) => {
    selected = id
    if (!collection) return false
    const part = collection.getObjectByName(id)
    if (!(part instanceof T.Mesh)) return false
    if (model) podium.remove(model)
    model = part.clone()
    model.material = paint
    model.geometry.computeBoundingBox()
    const box = model.geometry.boundingBox!
    const extent = box.getSize(new T.Vector3()),
      center = box.getCenter(new T.Vector3())
    const scale = Math.min(
      (character ? 2.27 : 1.99) / extent.y,
      2.36 / Math.hypot(extent.x, extent.z),
    )
    model.scale.setScalar(scale)
    model.position.set(-center.x * scale, -center.y * scale + 0.07, -center.z * scale)
    plinth.position.y = (-extent.y * scale) / 2 - 0.03
    top.position.y = plinth.position.y + 0.08
    podium.add(model, plinth, top)
    podium.rotation.y = character ? -0.391 : -0.51
    if (character) idleUntil = performance.now() + 1400
    canvas.dataset.model = id
    draw()
    return true
  }
  const drag = (e: PointerEvent) => {
    if (e.pointerId !== pointer) return
    podium.rotation.y = startAngle + (e.clientX - startX) * 0.023
    draw()
  }
  const grab = (e: PointerEvent) => {
    if (pointer !== null) return
    pointer = e.pointerId
    startX = e.clientX
    startAngle = podium.rotation.y
    canvas.setPointerCapture(e.pointerId)
  }
  const release = (e: PointerEvent) => {
    if (e.pointerId !== pointer) return
    pointer = null
    idleUntil = performance.now() + 1800
  }
  const rotate = (e: KeyboardEvent) => {
    if (!['ArrowLeft', 'ArrowRight', 'Home'].includes(e.key)) return
    e.preventDefault()
    podium.rotation.y =
      e.key === 'Home'
        ? -0.51
        : podium.rotation.y + ((e.key === 'ArrowRight' ? 1 : -1) * Math.PI) / 6
    idleUntil = performance.now() + 2400
    draw()
  }
  canvas.addEventListener('pointerdown', grab)
  canvas.addEventListener('pointermove', drag)
  canvas.addEventListener('lostpointercapture', release)
  canvas.addEventListener('keydown', rotate)
  canvas.addEventListener('webglcontextlost', onError)
  const geometries = new Set<T.BufferGeometry>()
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  loadModel(character ? '/assets/island/characters.glb' : '/assets/landmarks/exhibits.glb', (url) =>
    loader.loadAsync(url),
  )
    .then(({ scene: objects }) => {
      objects.traverse((obj) => {
        if (obj instanceof T.Mesh) {
          obj.material.dispose()
          if (disposed) obj.geometry.dispose()
          else geometries.add(obj.geometry)
        }
      })
      if (disposed) return
      collection = objects
      if (selected && !select(selected)) return onError()
      canvas.dataset.loaded = 'true'
      restart()
    })
    .catch(() => {
      if (!disposed) onError()
    })
  return {
    select,
    dispose() {
      disposed = true
      cancelAnimationFrame(frame)
      visibility.disconnect()
      reduced.removeEventListener('change', restart)
      resize.disconnect()
      canvas.removeEventListener('pointerdown', grab)
      canvas.removeEventListener('pointermove', drag)
      canvas.removeEventListener('lostpointercapture', release)
      canvas.removeEventListener('keydown', rotate)
      canvas.removeEventListener('webglcontextlost', onError)
      geometries.forEach((g) => g.dispose())
      plinth.geometry.dispose()
      top.geometry.dispose()
      plinth.material.dispose()
      top.material.dispose()
      paint.dispose()
      renderer.dispose()
      if (!canvas.isConnected) renderer.forceContextLoss()
    },
  }
}

export default function Exhibit(props: Props) {
  const { id, label, character = false } = props
  const canvas = useRef<HTMLCanvasElement>(null)
  const stage = useRef<ExhibitController | null>(null)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    if (!canvas.current || failed) return
    const fallback = () => setFailed(true)
    try {
      stage.current = createExhibit(canvas.current, fallback, character)
    } catch {
      fallback()
    }
    return () => {
      stage.current?.dispose()
      stage.current = null
    }
  }, [failed, character])
  useEffect(() => {
    stage.current?.select(id)
  }, [id])
  return (
    <div className="modelStage">
      {!failed && (
        <canvas aria-label={label + '立体模型，左右拖动或用方向键旋转'} tabIndex={0} ref={canvas} />
      )}
      {props.character ? (
        <img src={`/assets/island/people/${id}.webp`} alt={label} />
      ) : (
        <StationArt id={props.id} />
      )}
    </div>
  )
}
