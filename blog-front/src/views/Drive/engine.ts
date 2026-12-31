import * as T from 'three'
import { disposeStage, type Stage } from './launch'
import { arrivalAtmosphere } from './arrivalClouds'
import RAPIER from '@dimforge/rapier3d-compat'
import { buildSky } from './sky'
import { portrait, viewpoints, podView, vehicleView } from './viewpoints'
import { createCameraFlight } from './cameraFlight'
import { buildCar, buildIsland } from './models'
import { createVehicleBody, applyVehicleInput } from './physics'
import { StationArrival } from './arrival'
import { buildResidents } from './residents'
import { createSceneBody } from './scenePhysics'
import { solarState } from './dayCycle'
import { buildClimateScene } from './climateScene'
import { arrivalPose, createArrivalJourney, orbitDuration } from './journey'
import { cloudBounds } from './planetClouds'
import {
  atmosphereAt,
  coastEntry,
  coastalMist,
  eyeAltitude,
  frameApproach,
  globeRadius,
  overviewRadius,
  planetScale,
} from './planetSpace'
import {
  initialTelemetry,
  islandSize,
  spawn,
  stations as mainStops,
  travelStops as stations,
  tokens,
  type DriveInput,
  type IslandPin,
  type IslandSettings,
  type IslandTelemetry,
  type StationId,
} from './island'

export type EngineOptions = {
  getSettings: () => IslandSettings
  getInput: () => DriveInput
  onTelemetry: (data: IslandTelemetry) => void
  onStation: (id: StationId) => void
  onMailbox: () => void
  onProject: (id: IslandPin, x: number, y: number, first: boolean) => void
  onReady: () => void
  onOrbit: () => void
  shouldSkip: () => boolean
}
export type IslandEngine = ReturnType<typeof activateIsland>
let physicsReady: Promise<void> | undefined
export function preparePhysics() {
  return (physicsReady ??= RAPIER.init().catch((error) => {
    physicsReady = undefined
    throw error
  }))
}

export function activateIsland(
  canvas: HTMLCanvasElement,
  options: EngineOptions,
  stage: Stage,
  master: T.Group,
) {
  const { scene, renderer, camera, planet } = stage
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFShadowMap
  const daySky = new T.Color('#ade1ef'),
    duskSky = new T.Color('#ec9269')
  const daySun = new T.Color('#ffe4bd'),
    duskSun = new T.Color('#ff8447')
  const skyTarget = new T.Color(),
    spaceSky = new T.Color('#050e21')
  scene.background = new T.Color('#102537')
  scene.fog = new T.Fog('#102537', 90, 220)
  const skyLight = new T.Color('#d5f0ff')
  const moonLight = new T.Color('#8397e3')
  const twilight = new T.Color('#ffb697')
  const hemi = new T.HemisphereLight(skyLight, '#b89c81', 2.4)
  scene.add(hemi)
  const sun = new T.DirectionalLight('#ffe1ab', 3)
  sun.position.set(-45, 68, 32)
  sun.castShadow = true
  sun.shadow.mapSize.set(2048, 2048)
  Object.assign(sun.shadow.camera, {
    left: -84,
    right: 84,
    top: 84,
    bottom: -84,
    near: 1,
    far: 221,
  })
  sun.shadow.camera.updateProjectionMatrix()
  sun.shadow.normalBias = 0.045
  sun.shadow.bias = -0.00014
  sun.shadow.radius = 2
  scene.add(sun)
  const bounce = new T.DirectionalLight('#fff4e0', 0.852)
  bounce.position.set(48, 27, 43)
  scene.add(bounce)
  const moon = new T.DirectionalLight('#a8c9ed', 0.65)
  moon.castShadow = true
  moon.shadow = sun.shadow.clone()
  moon.shadow.mapSize.set(1024, 1024)
  scene.add(moon)
  const islandScene = new T.Scene()
  scene.add(islandScene)
  const updateSky = buildSky(scene)
  const models = buildIsland(islandScene, master),
    vehicle = buildCar(islandScene, models)
  const coastLayer = 1
  let snowCover = 0
  const climate = buildClimateScene(islandScene, coastLayer)
  const journey = createArrivalJourney()
  let orbitTime = stage.orbitTime
  if (!planet || options.shouldSkip()) journey.skip()
  else journey.step(Math.min(orbitTime, orbitDuration), false)
  let previousIntroPhase: 'orbit' | 'approach' | 'landed' = 'orbit'
  const world = new RAPIER.World({ x: 0, y: -18, z: 0 })
  world.timestep = 1 / 60
  let islandHour = new Date().getHours() + new Date().getMinutes() / 60
  const dynamics: { body: RAPIER.RigidBody; mesh: T.Object3D; x: number; z: number }[] = []
  for (const s of models.solids) {
    const body = createSceneBody(world, s)
    if (s.dynamic && s.mesh) dynamics.push({ body, mesh: s.mesh, x: s.x, z: s.z })
  }
  const body = createVehicleBody(world)
  const residents = buildResidents(islandScene, models, world, body)
  const collisionQueue = new RAPIER.EventQueue(true)
  const dustGeometry = new T.BufferGeometry(),
    dustArray = new Float32Array(60 * 3),
    dustAge = new Float32Array(60).fill(2)
  dustGeometry.setAttribute('position', new T.BufferAttribute(dustArray, 3))
  const dustMaterial = new T.PointsMaterial({
    color: '#eed7b3',
    size: 0.14,
    transparent: true,
    opacity: 0.5,
    depthWrite: false,
  })
  const dust = new T.Points(dustGeometry, dustMaterial)
  islandScene.add(dust)
  // Separate geometry from lighting. Keeping the same light set avoids
  // re-linking every shader as the camera enters the local cloud bank.
  islandScene.traverse((o) => {
    if (!(o instanceof T.Light)) o.layers.set(coastLayer)
  })
  let dustCursor = 0,
    frame = 0,
    last = performance.now(),
    accumulator = 0,
    time = 0,
    lastPublish = 0,
    lastQuality = options.getSettings().quality
  let fpsStart = last,
    fpsFrames = 0,
    fps = 60,
    adaptiveLow = false,
    disposed = false,
    visible = true
  const visited = new Set<StationId>(),
    collected = new Set<number>()
  const arrival = new StationArrival()
  let nearest: StationId | null = null,
    dragging = false,
    orbit = 0.75,
    zoom = 1,
    downX = 0,
    originX = 0,
    originY = 0,
    dragMoved = false
  const focus = new T.Vector3(0, 0, 0),
    targetFocus = new T.Vector3(),
    cameraTarget = new T.Vector3(),
    forward = new T.Vector3(),
    offset = new T.Vector3(),
    color = new T.Color()
  const raycaster = new T.Raycaster(),
    mouse = new T.Vector2()
  raycaster.layers.enable(coastLayer)
  let audio: AudioContext | null = null,
    oscillator: OscillatorNode | null = null,
    gain: GainNode | null = null
  const unlockSound = () => {
    if (!options.getSettings().sound) return
    if (!audio) {
      audio = new AudioContext()
      oscillator = audio.createOscillator()
      gain = audio.createGain()
      oscillator.type = 'triangle'
      oscillator.connect(gain)
      gain.connect(audio.destination)
      gain.gain.value = 0
      oscillator.start()
    }
    void audio.resume()
  }
  let reframe = true
  const resize = () => {
    const { width, height } = canvas.getBoundingClientRect()
    if (!width || !height) return
    const low = options.getSettings().quality === 'low' || adaptiveLow
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, low ? 1 : 1.7))
    renderer.setSize(width, height, false)
    // Keep moving shadows even on mobile. Only the shadow-map resolution changes.
    const size = low ? 1024 : 2048
    if (sun.shadow.mapSize.width !== size) {
      sun.shadow.mapSize.set(size, size)
      sun.shadow.map?.dispose()
      sun.shadow.map = null
    }
    if (camera.aspect !== width / height) reframe = true
    camera.aspect = width / height
    camera.updateProjectionMatrix()
  }
  const observer = new ResizeObserver(resize)
  observer.observe(canvas)
  resize()
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)')
  const reset = () => {
    arrival.suppress(null)
    body.setTranslation(spawn, true)
    body.setRotation({ x: 0, y: 0, z: 0, w: 1 }, true)
    body.setLinvel({ x: 0, y: 0, z: 0 }, true)
    body.setAngvel({ x: 0, y: 0, z: 0 }, true)
    options.onTelemetry({
      ...initialTelemetry,
      ...residents.telemetry(time),
      collected: collected.size,
      visited: [...visited],
      fps,
    })
  }
  const postalMarker = models.markers.find((marker) => marker.id === 'guestbook')!
  const available = (id: StationId) =>
    id !== 'guestbook' || options.getSettings().enableGuestbook !== false
  const teleport = (id: StationId) => {
    if (!available(id)) return
    const s = stations.find((s) => s.id === id)!
    body.setTranslation({ x: s.x, y: 1.1, z: s.z }, true)
    body.setLinvel({ x: 0, y: 0, z: 0 }, true)
    body.setAngvel({ x: 0, y: 0, z: 0 }, true)
    visited.add(id)
    nearest = id
    arrival.suppress(id)
    options.onStation(id)
  }
  const readHere = () => {
    if (nearest) {
      arrival.suppress(nearest)
      visited.add(nearest)
    }
  }
  const interact = () => {
    if (nearest) {
      readHere()
      options.onStation(nearest)
    }
  }
  const visitResident = (id: string) => {
    const target = residents.telemetry(time).residents.find((r) => r.id === id)
    if (!target) return
    let approach: { x: number; y: number; z: number; yaw: number } | null = null
    for (const yaw of [0, Math.PI / 2, -Math.PI / 2, Math.PI, 0.75, -0.75, 2.4, -2.4]) {
      const x = target.x - Math.sin(yaw) * 6,
        z = target.z - Math.cos(yaw) * 6
      if (Math.abs(x) > 48 || Math.abs(z) > 44) continue
      const floor = world.castRay(
        new RAPIER.Ray({ x, y: 8, z }, { x: 0, y: -1, z: 0 }),
        12,
        true,
        undefined,
        undefined,
        undefined,
        body,
        (c) => c.parent()?.isFixed() ?? true,
      )
      if (!floor || 8 - floor.timeOfImpact > 0.4) continue
      const groundY = 8 - floor.timeOfImpact
      const rotation = { x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) }
      const blocked = world.castShape(
        { x, y: groundY + 1.15, z },
        rotation,
        { x: Math.sin(yaw), y: 0, z: Math.cos(yaw) },
        new RAPIER.Cuboid(1.02, 1.12, 1.56),
        0.01,
        2.4,
        true,
        undefined,
        undefined,
        undefined,
        body,
      )
      if (blocked) continue
      approach = { x, y: groundY + 0.8, z, yaw }
      break
    }
    if (!approach) return
    body.setTranslation(approach, true)
    body.setRotation(
      { x: 0, y: Math.sin(approach.yaw / 2), z: 0, w: Math.cos(approach.yaw / 2) },
      true,
    )
    body.setLinvel({ x: 0, y: 0, z: 0 }, true)
    body.setAngvel({ x: 0, y: 0, z: 0 }, true)
    arrival.suppress(null)
  }
  const projected = new T.Vector3()
  const flight = createCameraFlight()
  let followBearing = 0
  let previousOverview = true
  let previousDriving = false
  let previousView: number | undefined,
    photoOrbit = 0,
    pitch = 0.43,
    distanceScale = 1,
    downY = 0
  let captureRequest: ((image: Blob | null) => void) | undefined
  const capture = () =>
    new Promise<Blob>((resolve, reject) => {
      if (captureRequest || disposed || !visible) return reject(new Error('No frame available'))
      captureRequest = (blob) =>
        blob ? resolve(blob) : reject(new Error('Could not encode frame'))
    })
  const pointers = new Map<number, T.Vector2>()
  const pinchRange = () => {
    const [a, b] = pointers.values()
    return a && b ? Math.max(1, a.distanceTo(b)) : 0
  }
  const onDown = (event: PointerEvent) => {
    if (journey.phase !== 'landed' || options.getSettings().paused) return
    unlockSound()
    dragging = true
    dragMoved = pointers.size > 0
    downX = event.clientX
    downY = event.clientY
    pointers.set(event.pointerId, new T.Vector2(downX, downY))
    originX = downX
    originY = event.clientY
    canvas.setPointerCapture(event.pointerId)
  }
  const onMove = (event: PointerEvent) => {
    if (!dragging || !pointers.has(event.pointerId)) return
    const settings = options.getSettings()
    const span = pinchRange()
    pointers.get(event.pointerId)?.set(event.clientX, event.clientY)
    if (settings.viewpoint !== undefined) {
      if (span) distanceScale = T.MathUtils.clamp((distanceScale * span) / pinchRange(), 0.54, 2.8)
      else {
        photoOrbit -= (event.clientX - downX) * 0.006
        pitch = T.MathUtils.clamp(pitch + (event.clientY - downY) * 0.005, 0.105, 1.479)
      }
      downX = event.clientX
      downY = event.clientY
      return
    }
    if (Math.abs(event.clientX - originX) + Math.abs(event.clientY - originY) > 4) dragMoved = true
    if (settings.driving && !settings.overview) return
    if (span) {
      dragMoved = true
      zoom = T.MathUtils.clamp((zoom * span) / pinchRange(), 0.65, 1.5)
      return
    }
    const dx = event.clientX - downX
    orbit += dx * 0.005
    downX = event.clientX
  }
  const onUp = (event: PointerEvent) => {
    pointers.delete(event.pointerId)
    if (pointers.size) {
      const remaining = pointers.values().next().value!
      downX = remaining.x
      downY = remaining.y
      return
    }
    if (
      event.type === 'pointerup' &&
      dragging &&
      !dragMoved &&
      !options.getSettings().paused &&
      options.getSettings().viewpoint === undefined
    ) {
      const rect = canvas.getBoundingClientRect()
      mouse.set(
        ((event.clientX - rect.left) / rect.width) * 2 - 1,
        (-(event.clientY - rect.top) / rect.height) * 2 + 1,
      )
      raycaster.setFromCamera(mouse, camera)
      if (raycaster.intersectObject(models.mailbox.root, true).length) {
        dragging = false
        options.onMailbox()
        return
      }
      const hits = raycaster.intersectObjects(models.markers.map((m) => m.pin))
      if (hits[0]) {
        const marker = models.markers.find((m) => m.pin === hits[0].object)
        if (marker) teleport(marker.id)
      } else {
        const point = raycaster.ray.intersectPlane(
          new T.Plane(new T.Vector3(0, 1, 0), 0),
          new T.Vector3(),
        )
        const station =
          point && stations.find((s) => Math.hypot(point.x - s.x, point.z - s.z) < 3.2)
        if (station) teleport(station.id)
        else if (!options.getSettings().driving) {
          const building = stations.find(({ building: [x, y, z] }) => {
            projected.set(x, y * 0.4, z).project(camera)
            return (
              Math.hypot(
                (projected.x - mouse.x) * rect.width,
                (projected.y - mouse.y) * rect.height,
              ) < 54
            )
          })
          if (building) teleport(building.id)
        }
      }
    }
    dragging = false
  }
  const onWheel = (event: WheelEvent) => {
    if (journey.phase !== 'landed' || options.getSettings().paused) return
    event.preventDefault()
    if (options.getSettings().viewpoint !== undefined) {
      distanceScale = T.MathUtils.clamp(distanceScale * Math.exp(event.deltaY * 0.001), 0.54, 2.8)
      return
    }
    zoom = T.MathUtils.clamp(zoom + event.deltaY * 0.0006, 0.65, 1.5)
  }
  const onVisibility = () => {
    visible = !document.hidden
    last = performance.now()
    fpsStart = last
    fpsFrames = 0
    accumulator = 0
    if (!visible && gain) gain.gain.value = 0
  }
  const contextLost = (event: Event) => {
    event.preventDefault()
    visible = false
    canvas.dispatchEvent(
      new CustomEvent('island-error', { detail: '显卡连接暂时中断，请重新加载岛屿。' }),
    )
  }
  canvas.addEventListener('pointerdown', onDown)
  canvas.addEventListener('pointermove', onMove)
  canvas.addEventListener('pointerup', onUp)
  canvas.addEventListener('pointercancel', onUp)
  canvas.addEventListener('wheel', onWheel, { passive: false })
  canvas.addEventListener('webglcontextlost', contextLost)
  document.addEventListener('visibilitychange', onVisibility)
  const updatePhysics = (input: DriveInput, drive: boolean) => {
    residents.step(time)
    applyVehicleInput(body, input, drive)
    const velocity = body.linvel()
    world.step(collisionQueue)
    residents.collisions(collisionQueue, velocity, time)
  }
  let firstDraw = true
  let pausedDraw = 0
  let reading = false
  const render = (now: number) => {
    if (disposed) return
    frame = requestAnimationFrame(render)
    if (!visible) return
    const settings = options.getSettings()
    const view = settings.follow
      ? portrait
      : settings.viewpoint === undefined
        ? undefined
        : viewpoints[settings.viewpoint]
    const changingView = previousView !== settings.viewpoint
    if (changingView) {
      previousView = settings.viewpoint
      if (view) {
        const { y } = body.linvel()
        body.setLinvel({ x: 0, y, z: 0 }, true)
        body.setAngvel({ x: 0, y: 0, z: 0 }, true)
        photoOrbit = view.angle
        pitch = view.pitch
        distanceScale = 1
      }
    }
    if (settings.reading && !reading) {
      if (nearest) readHere()
      // A direct click can open the book while coasting. Park before resuming.
      const vertical = body.linvel().y
      body.setLinvel({ x: 0, y: vertical, z: 0 }, true)
      body.setAngvel({ x: 0, y: 0, z: 0 }, true)
    }
    reading = !!settings.reading
    // Preserve the world and its WebGL context while a postcard or the book is open.
    // A small number of draws still lets lighting, camera easing and resize settle.
    if (settings.paused) {
      fpsFrames = 0
      fpsStart = now
      if (!reframe && now - pausedDraw < 100) return
      pausedDraw = now
    }
    const elapsed = Math.max(0, (now - last) / 1000)
    const dt = Math.min(elapsed, 0.08)
    last = now
    const input = options.getInput()
    if (settings.quality !== lastQuality) {
      lastQuality = settings.quality
      adaptiveLow = false
      resize()
    }
    fpsFrames++
    if (now - fpsStart > 2000) {
      fps = Math.round((fpsFrames * 1000) / (now - fpsStart))
      fpsFrames = 0
      fpsStart = now
      if (settings.quality === 'auto' && fps < 28 && !adaptiveLow) {
        adaptiveLow = true
        resize()
      }
    }
    if (!settings.paused) {
      orbitTime += dt
      // Keep the cinematic on visible wall time even when the device cannot
      // sustain 12.5 fps. Only physics needs the capped simulation step.
      journey.step(elapsed, reduced.matches)
      const simulationDt = journey.phase === 'orbit' ? 0 : dt
      time += simulationDt

      accumulator += simulationDt
      while (accumulator >= 1 / 60) {
        updatePhysics(
          view ? { brake: true, boost: false, throttle: 0, steer: 0 } : input,
          settings.driving && !view,
        )
        accumulator -= 1 / 60
      }
    } else accumulator = 0
    const p = body.translation(),
      q = body.rotation(),
      v = body.linvel(),
      speed = Math.hypot(v.x, v.z),
      yaw = 2 * Math.atan2(q.y, q.w)
    if (
      p.y < -5 ||
      Math.abs(p.x) > islandSize.width / 2 + 3 ||
      Math.abs(p.z) > islandSize.depth / 2 + 3
    )
      reset()
    vehicle.car.position.set(p.x, p.y - 0.5, p.z)
    vehicle.car.quaternion.set(q.x, q.y, q.z, q.w)
    if (!settings.paused) {
      const longitudinal = v.x * Math.sin(yaw) + v.z * Math.cos(yaw)
      vehicle.wheels.forEach((w) => {
        w.rotation.x += (longitudinal * dt) / 0.38
      })
      vehicle.steering.slice(2).forEach((w) => {
        w.rotation.y = -input.steer * 0.35
      })
      vehicle.body.rotation.z = T.MathUtils.lerp(
        vehicle.body.rotation.z,
        input.steer * Math.min(speed / 80, 0.12),
        0.1,
      )
      vehicle.body.rotation.x = T.MathUtils.lerp(
        vehicle.body.rotation.x,
        input.throttle * -0.025,
        0.1,
      )
      dynamics.forEach(({ body, mesh }) => {
        const p = body.translation(),
          q = body.rotation()
        mesh.position.set(p.x, p.y, p.z)
        mesh.quaternion.set(q.x, q.y, q.z, q.w)
      })
      if (speed > 3 && settings.driving && !reduced.matches) {
        const i = (dustCursor++ % 60) * 3
        dustArray[i] = p.x - Math.sin(yaw) * 1.5 + (Math.random() - 0.5)
        dustArray[i + 1] = 0.25
        dustArray[i + 2] = p.z - Math.cos(yaw) * 1.5 + (Math.random() - 0.5)
        dustAge[i / 3] = 0
      }
      for (let i = 0; i < 60; i++) {
        dustAge[i] += dt
        if (dustAge[i] < 0.8) dustArray[i * 3 + 1] += 0.25 * dt
        else dustArray[i * 3 + 1] = -10
      }
      dustGeometry.attributes.position.needsUpdate = true
    }
    if (settings.dayCycle)
      islandHour = settings.realHour ?? new Date().getHours() + new Date().getMinutes() / 60
    if (!settings.dayCycle) islandHour = settings.fixedHour ?? (settings.dark ? 0 : 12)
    const solar = solarState(islandHour)
    const intro = journey.progress
    const breeze = settings.breeze ?? 1
    const inCoast = intro >= coastEntry
    if (inCoast) camera.layers.enable(coastLayer)
    else camera.layers.disable(coastLayer)
    models.animate(
      time,
      solar,
      reduced.matches || settings.paused,
      breeze,
      !!view,
      T.MathUtils.smootherstep(intro, coastEntry, 0.69),
    )
    models.mailbox.update(!!settings.unread, solar.night, dt, reduced.matches)
    postalMarker.pin.visible = postalMarker.rim.visible = !view && available('guestbook')
    nearest = null
    let distance = Infinity
    stations.forEach((s) => {
      if (!available(s.id)) return
      const d = Math.hypot(p.x - s.x, p.z - s.z)
      if (d < 7 && d < distance) {
        distance = d
        nearest = s.id
        visited.add(s.id)
      }
    })
    const arrived = arrival.update(
      nearest,
      distance,
      speed,
      dt,
      settings.driving &&
        !view &&
        !settings.paused &&
        p.y < 1.1 &&
        (input.brake || !input.throttle) &&
        !input.steer,
    )
    if (arrived) options.onStation(arrived)
    tokens.forEach(([x, z], i) => {
      models.tokenMeshes[i].visible = !view && !collected.has(i)
      if (!view && !collected.has(i) && Math.hypot(p.x - x, p.z - z) < 1.7) {
        collected.add(i)
        models.tokenMeshes[i].visible = false
      }
    })
    scene.background = (scene.background as T.Color).lerp(
      skyTarget
        .set('#102537')
        .lerp(daySky, solar.daylight)
        .lerp(duskSky, solar.dusk * 0.856),
      1 - Math.exp(-dt * 3.12),
    )
    ;(scene.fog as T.Fog).color.copy(scene.background as T.Color)
    bounce.intensity = 0.127 + solar.daylight * 0.627
    bounce.color.copy(daySun).lerp(twilight, solar.dusk).lerp(moonLight, solar.night)
    hemi.intensity = T.MathUtils.lerp(
      hemi.intensity,
      0.951 + solar.daylight * 0.97,
      1 - Math.exp(-dt * 3),
    )
    hemi.color.lerp(
      color
        .copy(skyLight)
        .lerp(moonLight, solar.night)
        .lerp(twilight, solar.dusk * 0.413),
      1 - Math.exp(-dt * 3),
    )
    sun.intensity = T.MathUtils.lerp(
      sun.intensity,
      solar.daylight * (3.31 + 0.76 * solar.dusk),
      1 - Math.exp(-dt * 3),
    )
    sun.color.lerp(color.copy(daySun).lerp(duskSun, solar.dusk * 0.886), 1 - Math.exp(-dt * 3))
    sun.position
      .set(...solar.sun)
      .normalize()
      .multiplyScalar(109)
    moon.position
      .set(...solar.moon)
      .normalize()
      .multiplyScalar(109)
    moon.intensity = solar.night * 1.19
    sun.shadow.intensity = solar.daylight
    moon.shadow.intensity = solar.night * 0.76
    // Both PCF samplers need a depth texture even if one light is off.
    // Once allocated, only update shadows that contribute to the frame.
    sun.shadow.autoUpdate = !sun.shadow.map || solar.daylight > 0.001
    moon.shadow.autoUpdate = !moon.shadow.map || solar.night > 0.001
    renderer.toneMappingExposure = T.MathUtils.lerp(
      renderer.toneMappingExposure,
      1.14 - solar.daylight * 0.13,
      0.04,
    )
    vehicle.headlight.intensity = solar.night * 30
    const overview = settings.overview || !settings.driving
    const wide = camera.aspect > 1.16
    const narrow = camera.aspect < 0.85
    if (view) {
      let radius = Math.max(view.radius, view.portrait / camera.aspect) * distanceScale
      let heading = photoOrbit
      if (settings.follow) {
        const actor = residents.follow(settings.follow, targetFocus)
        const diff = actor.yaw - followBearing
        if (changingView) followBearing = actor.yaw
        else
          followBearing += Math.atan2(Math.sin(diff), Math.cos(diff)) * (1 - Math.exp(-dt * 3.41))
        radius *= actor.height
        if (camera.aspect < 0.78) targetFocus.y -= actor.height * 0.111
        heading += followBearing
      } else if (settings.viewpoint === podView) heading += models.trackPod(targetFocus)
      else if (view.focus) targetFocus.fromArray(view.focus)
      else {
        heading += yaw
        targetFocus.set(p.x, p.y + 0.55, p.z)
      }
      offset
        .set(
          Math.sin(heading) * Math.cos(pitch),
          Math.sin(pitch),
          Math.cos(heading) * Math.cos(pitch),
        )
        .multiplyScalar(radius)
    } else if (overview) {
      // Use the camera's side vector to keep the island next to the title
      // throughout rotation. In portrait, reserve space above and below it.
      const radius =
        zoom *
        (settings.driving ? Math.max(148, 160 / camera.aspect) : overviewRadius(camera.aspect))
      const lateral =
        wide && !settings.driving ? (0.145 * radius * Math.min(camera.aspect, 2.55)) / zoom : 0
      const lift = !wide && !settings.driving ? 0.068 * radius : -3
      targetFocus.set(-Math.cos(orbit) * lateral, lift, Math.sin(orbit) * lateral)
      offset.set(Math.sin(orbit) * radius, radius * 0.85, Math.cos(orbit) * radius)
    } else {
      const radius = (narrow ? 14.4 : 11.6) * zoom
      forward.set(Math.sin(yaw), 0, Math.cos(yaw))
      targetFocus.set(p.x + forward.x * 1.81, 1.51, p.z + forward.z * 1.81)
      offset.set(
        (-forward.x + 0.486 * forward.z) * radius,
        0.635 * radius,
        (-forward.z - 0.486 * forward.x) * radius,
      )
    }
    models.clearView(
      vehicle.car.position,
      yaw,
      settings.driving && !settings.overview && !view,
      settings.follow || settings.viewpoint === vehicleView ? targetFocus : undefined,
    )
    cameraTarget.copy(targetFocus).add(offset)
    const changingMode =
      !view && (previousDriving !== settings.driving || previousOverview !== overview)
    previousDriving = settings.driving
    previousOverview = overview
    const snap =
      reframe ||
      previousIntroPhase !== 'landed' ||
      ((changingView || changingMode) && reduced.matches)
    if (snap) {
      flight.cancel()
      focus.copy(targetFocus)
    } else if (changingView || changingMode) {
      flight.depart(camera.position, focus, cameraTarget, changingMode && !changingView)
    }
    const flying = !reading && flight.advance(dt, camera.position, focus, cameraTarget, targetFocus)
    if (!flying && !snap && !reading) {
      focus.lerp(targetFocus, 1 - Math.exp(-dt * 5))
      cameraTarget.copy(focus).add(offset)
    }
    frameApproach(camera, intro)
    if (intro < 1) {
      const pose = arrivalPose(intro, cameraTarget, focus, camera.aspect)
      camera.position.copy(pose.position)
      camera.lookAt(pose.focus)
    } else {
      if (snap) camera.position.copy(cameraTarget)
      else if (!reading && !flying)
        camera.position.lerp(cameraTarget, 1 - Math.exp(-dt * (view ? 6 : 3)))
      camera.lookAt(focus)
    }
    reframe = false
    previousIntroPhase = journey.phase
    residents.animate(time, camera, overview, reduced.matches, !!view)
    const distanceToFocus = camera.position.distanceTo(focus)
    const scale = planetScale(camera.aspect)
    const altitude = eyeAltitude(camera.position, scale)
    const air = intro === 1 ? 1 : atmosphereAt(altitude)
    // One camera, one depth buffer. The horizon, swell and fog all settle
    // continuously as we leave the curvature of the globe behind.
    const background = scene.background as T.Color
    if (intro < 1) background.copy(spaceSky).lerp(skyTarget, air)
    const wind = reduced.matches ? 0 : breeze
    const mist =
      planet?.animate(intro, orbitTime, camera.aspect, solar.night, air, solar.dusk, wind) ??
      arrivalAtmosphere(1)
    const curvature = intro === 1 ? 0 : T.MathUtils.smootherstep(altitude, 24, 62)
    models.setGlobe(scale * globeRadius, curvature, air)
    updateSky(solar, background, time, wind, air)
    const far = Math.max(intro < 1 ? 4200 * scale : 900, distanceToFocus + 350)
    const near = intro < 1 || (overview && distanceToFocus > 75) ? 8 : 0.1
    if (Math.abs(camera.far - far) > 10 || camera.near !== near) {
      camera.near = near
      camera.far = far
      camera.updateProjectionMatrix()
    }
    const fog = scene.fog as T.Fog
    const aerialHaze = intro < 1 ? air * T.MathUtils.smoothstep(altitude, 18, 36) : 0
    fog.near = distanceToFocus * (1 - 0.92 * aerialHaze) + 50 + (1 - air) * scale * 45
    fog.far = distanceToFocus + 180 + (1 - air) * scale * 315
    const bank = coastalMist(intro)
    fog.near = T.MathUtils.lerp(fog.near, 0, bank)
    fog.far = T.MathUtils.lerp(fog.far, distanceToFocus * 0.32, bank)
    fog.color.copy(background)
    if (intro >= 1 && settings.weather === 'fog') {
      fog.near = distanceToFocus * 0.32
      fog.far = distanceToFocus + 48
      fog.color.set('#b7cbd4').multiplyScalar(0.25 + 0.75 * solar.daylight)
    }
    const overcast =
      settings.weather === 'rain' || settings.weather === 'cloudy' || settings.weather === 'snow'
    if (overcast) sun.intensity = Math.min(sun.intensity, solar.daylight * 1.5)
    models.festival.value =
      settings.decoration === 'christmas'
        ? 1
        : settings.decoration === 'spring'
          ? 2
          : settings.decoration === 'birthday'
            ? 3
            : 0
    if (intro >= 1)
      snowCover = T.MathUtils.clamp(
        snowCover + elapsed * (settings.weather === 'snow' ? 1 / 35 : -1 / 50),
        0,
        1,
      )
    models.snow.value = settings.decoration === 'christmas' ? 1 : snowCover
    models.rain.value = settings.weather === 'rain' ? 1 : 0
    if (intro >= 1 && settings.weather === 'rain') {
      fog.near = distanceToFocus * 0.58
      fog.far = distanceToFocus + 95
      fog.color.set('#465972').multiplyScalar(0.3 + solar.daylight * 0.7)
      sun.intensity = Math.min(sun.intensity, 0.48)
    }
    climate.update(
      dt,
      settings.weather,
      settings.decoration,
      !reduced.matches && !settings.paused,
      intro >= 1,
      settings.quality === 'low' || adaptiveLow,
    )
    if (gain && oscillator && audio) {
      gain.gain.setTargetAtTime(
        settings.sound && settings.driving && !settings.paused ? 0.025 : 0,
        audio.currentTime,
        0.1,
      )
      oscillator.frequency.setTargetAtTime(45 + speed * 6, audio.currentTime, 0.1)
    }
    if (now - lastPublish > 100) {
      const inhabitants = residents.telemetry(time)
      options.onTelemetry({
        snowCover: models.snow.value,
        hour: islandHour,
        daylight: solar.daylight,
        intro,
        introPhase: journey.phase,
        y: p.y,
        x: p.x,
        z: p.z,
        yaw,
        speed: Math.round(speed * 3.6),
        nearest,
        collected: collected.size,
        visited: [...visited],
        fps,
        ...inhabitants,
      })
      lastPublish = now
      canvas.dataset.audioState = audio?.state || 'off'
      canvas.dataset.snow = String(models.snow.value)
      canvas.dataset.hour = String(islandHour)
      canvas.dataset.weather = settings.weather ?? 'unavailable'
      canvas.dataset.decoration = settings.decoration ?? 'none'
      canvas.dataset.intro = String(intro)
      canvas.dataset.flightSeconds = String(journey.elapsed)
      canvas.dataset.introPhase = journey.phase
      canvas.dataset.islandVisible = String(camera.layers.test(islandScene.layers))
      canvas.dataset.cloudCover = String(mist.cover)
      canvas.dataset.cloudClearing = String(mist.clearing)
      canvas.dataset.cloudRendering = String(mist.travel > 0 && mist.clearing < 1)
      canvas.dataset.planetAltitude = String(altitude)
      canvas.dataset.cloudLayer =
        altitude > cloudBounds.top - globeRadius
          ? 'above'
          : altitude > cloudBounds.bottom - globeRadius
            ? 'inside'
            : 'below'
      canvas.dataset.surfaceScale = String(scale)
      if (intro < 1) {
        camera.updateMatrixWorld()
        const center = projected.set(0, 0, 0).project(camera)
        canvas.dataset.islandCenter = JSON.stringify([center.x, center.y])
      }
      canvas.dataset.camera = JSON.stringify({
        position: camera.position.toArray(),
        target: cameraTarget.toArray(),
        focus: focus.toArray(),
        follow: settings.follow,
      })
      canvas.dataset.environment = JSON.stringify({
        ...models.motionTelemetry(),
      })
      canvas.dataset.daylight = String(solar.daylight)
      canvas.dataset.sunHeight = String(sun.position.y)
      canvas.dataset.lighting = JSON.stringify({
        sun: sun.intensity,
        moon: moon.intensity,
        headlights: vehicle.headlight.intensity,
        sunVector: sun.position.toArray(),
        moonVector: moon.position.toArray(),
        shadows: sun.shadow.mapSize.width,
      })
      canvas.dataset.residents = JSON.stringify(inhabitants.residents)
      canvas.dataset.islandSize = `${islandSize.width}x${islandSize.depth}`
      canvas.dataset.hits = String(inhabitants.hits)
      canvas.dataset.propsMoved = String(
        dynamics.filter((d) => {
          const p = d.body.translation()
          return Math.hypot(p.x - d.x, p.z - d.z) > 0.35
        }).length,
      )
      canvas.dataset.props = JSON.stringify(
        dynamics.map((d) => ({
          name: d.mesh.name,
          origin: { x: d.x, z: d.z },
          position: d.body.translation(),
          rotation: d.body.rotation(),
          mass: d.body.mass(),
          colliders: d.body.numColliders(),
        })),
      )
    }
    // The orbital camera cannot see the coast. Avoid its shadow passes and
    // the previous zero-size full island draw on the critical first frame.
    renderer.shadowMap.enabled = inCoast
    renderer.render(scene, camera)
    if (firstDraw) {
      firstDraw = false
      performance.mark('island:world')
      options.onReady()
    }
    // Read only the rendered frame. No DOM, remote service or permanent drawing buffer.
    if (captureRequest) {
      canvas.toBlob(captureRequest, 'image/png')
      captureRequest = undefined
    }
    if (intro === 1 && !view) {
      // Place the mailbox after the main destinations, before the smaller badges.
      for (const [i, station] of stations.entries()) {
        if (i === mainStops.length) {
          projected.copy(models.mailbox.root.position)
          projected.y = models.mailbox.root.scale.y * (settings.unread ? 4.05 : 3.52)
          projected.project(camera)
          options.onProject(
            'mailbox',
            (1 + projected.x) * 50,
            Math.abs(projected.z) <= 1 ? (1 - projected.y) * 50 : -1,
            false,
          )
        }
        if (settings.driving && !settings.overview) projected.set(station.x, 6.5, station.z)
        else projected.fromArray(station.building)
        projected.project(camera)
        options.onProject(
          station.id,
          (1 + projected.x) * 50,
          Math.abs(projected.z) <= 1 ? (1 - projected.y) * 50 : -1,
          i === 0,
        )
      }
    }
    canvas.dataset.drawCalls = String(renderer.info.render.calls)
  }
  options.onTelemetry({ ...initialTelemetry, intro: journey.progress, introPhase: journey.phase })
  performance.mark('island:constructed')
  frame = requestAnimationFrame(render)
  const dispose = () => {
    if (disposed) return
    disposed = true
    captureRequest?.(null)
    captureRequest = undefined
    cancelAnimationFrame(frame)
    observer.disconnect()
    canvas.removeEventListener('pointerdown', onDown)
    canvas.removeEventListener('pointermove', onMove)
    canvas.removeEventListener('pointerup', onUp)
    canvas.removeEventListener('pointercancel', onUp)
    canvas.removeEventListener('wheel', onWheel)
    canvas.removeEventListener('webglcontextlost', contextLost)
    document.removeEventListener('visibilitychange', onVisibility)
    climate.dispose()
    models.textures.forEach((t) => t.dispose())
    residents.dispose()
    world.free()
    collisionQueue.free()
    sun.shadow.dispose()
    moon.shadow.dispose()
    disposeStage(stage)
    oscillator?.stop()
    void audio?.close()
  }
  return {
    reset,
    capture,
    teleport,
    visitResident,
    readHere,
    interact,
    unlockSound,
    dispose,
    skipIntro: () => {
      journey.skip()
    },
  }
}
