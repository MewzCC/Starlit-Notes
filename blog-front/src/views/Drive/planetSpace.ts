import { MathUtils, type PerspectiveCamera } from 'three'

// Framing is independent of driving zoom. Both the planet and the initial
// camera are scaled together to preserve altitude through the cloud layer.
export function overviewRadius(aspect: number) {
  return aspect > 1.16 ? Math.max(166, 269 / aspect) : Math.max(239, 165 / aspect)
}

export function planetScale(aspect: number) {
  const heightFactor = aspect > 1.16 ? 1 : 1.08
  return ((8 * overviewRadius(aspect) * heightFactor) / 145) * Math.max(1, (0.5 / aspect) ** 0.75)
}

// Fit the full ellipse and solar arrays in the opening composition. Ease back to
// a centred, unzoomed lens before entering the volumetric cloud field.
export function frameApproach(camera: PerspectiveCamera, intro: number) {
  const framing = 1 - MathUtils.smoothstep(intro, 0.13, 0.36)
  if (!framing) {
    if (camera.view?.enabled) {
      camera.zoom = 1
      camera.clearViewOffset()
    }
    return
  }
  const aspect = camera.aspect
  const wide = aspect > 1.16
  const orbitalZoom = wide
    ? Math.min(1.24, aspect * 0.78)
    : Math.min(0.918 + 0.157 * MathUtils.smoothstep(aspect, 0.24, 0.79), 1.03 / aspect)
  camera.zoom = 1 + (orbitalZoom - 1) * framing
  camera.setViewOffset(
    aspect,
    1,
    wide ? -0.176 * aspect * framing : 0,
    wide ? 0 : -0.085 * framing,
    aspect,
    1,
  )
}

export const globeRadius = 140
export const seaOffset = 2.75
// The island sits at the pole of the actual globe, with the sea at its feet.
// Eye height is measured in planet-local units, independent of the viewport.
export function eyeAltitude(eye: { x: number; y: number; z: number }, scale: number) {
  return (
    Math.hypot(eye.x / scale, (eye.y + seaOffset) / scale + globeRadius, eye.z / scale) -
    globeRadius
  )
}

// Fog reaches the camera before local geometry enters the frustum. Once
// inside the bank, ease the visibility range back out over the same coast.
export const coastEntry = 0.56
export function coastalMist(progress: number) {
  return (
    MathUtils.smootherstep(progress, 0.47, coastEntry) *
    (1 - MathUtils.smootherstep(progress, coastEntry, 0.7))
  )
}

export function atmosphereAt(altitude: number) {
  return 1 - MathUtils.smootherstep(altitude, 58, 220)
}
