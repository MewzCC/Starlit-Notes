import * as T from 'three'
import { globeRadius, planetScale, seaOffset } from './planetSpace'
export { buildPlanet } from './planet'

const approachBoundary = 0.43
const approachSeconds = 7
const cloudPaceSeconds = 20
export const arrivalDuration = approachSeconds + (1 - approachBoundary) * cloudPaceSeconds
export const orbitDuration = 1.2
export function createArrivalJourney() {
  let phase: 'orbit' | 'approach' | 'landed' = 'orbit'
  let seconds = 0
  return {
    skip() {
      phase = 'landed'
      seconds = arrivalDuration
    },
    step(dt: number, reduced: boolean) {
      if (phase === 'orbit') {
        seconds += dt
        if (seconds < orbitDuration) return
        phase = 'approach'
        dt = seconds - orbitDuration
        seconds = 0
      }
      if (phase !== 'approach') return
      seconds = reduced ? arrivalDuration : Math.min(arrivalDuration, seconds + dt)
      if (seconds >= arrivalDuration) phase = 'landed'
    },
    get phase() {
      return phase
    },
    get elapsed() {
      return phase === 'orbit' ? 0 : seconds
    },
    get progress() {
      return phase === 'orbit' ? 0 : arrivalProgress(seconds)
    },
  }
}
export function arrivalProgress(seconds: number, reduced = false) {
  if (reduced) return 1
  const elapsed = Math.max(0, seconds)
  if (elapsed < approachSeconds) {
    const t = elapsed / approachSeconds
    const endSlope = approachSeconds / (approachBoundary * cloudPaceSeconds)
    // Accelerate the approach, matching the original cloud speed at the boundary.
    return approachBoundary * ((2 - endSlope) * t + (endSlope - 1) * t * t)
  }
  return Math.min(1, approachBoundary + (elapsed - approachSeconds) / cloudPaceSeconds)
}
export function arrivalPose(
  progress: number,
  destination: T.Vector3,
  focus: T.Vector3,
  aspect: number,
) {
  const scale = planetScale(aspect)
  const p = T.MathUtils.clamp(progress, 0, 1)
  const inverseAspect = Math.max(1, 1 / aspect)
  const opening = new T.Vector3(560 * inverseAspect, 520, 645 * inverseAspect).multiplyScalar(scale)
  const eased = T.MathUtils.smootherstep(p, 0, 1)
  const approach = (Math.exp(-7 * eased) - Math.exp(-7)) / (1 - Math.exp(-7))
  // Retain forward motion below the clouds. This correction and both its
  // derivatives vanish at the endpoints, independent of screen orientation.
  const glide = T.MathUtils.smootherstep(p, 0.22, 0.55) * (1 - T.MathUtils.smootherstep(p, 0.54, 1))
  const remaining = approach + (0.005 * glide) / inverseAspect
  const position = destination.clone().lerp(opening, remaining)

  // Sight the surface point under the island, then allow room for the
  // homepage on the left. Never pitch down past the destination and back.
  const target = new T.Vector3(0, -globeRadius * scale - seaOffset, 0)
    .multiplyScalar(1 - T.MathUtils.smootherstep(p, 0.09, 0.365))
    .addScaledVector(focus, T.MathUtils.smootherstep(p, 0.53, 1))
  return { position, focus: target }
}
