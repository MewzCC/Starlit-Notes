import { MathUtils, Vector3 } from 'three'

// Interpolate the camera and its bearing separately. A straight lerp of both
// endpoints can flip the view through the ground on a 180 degree turn.
export function createCameraFlight() {
  const start = new Vector3()
  const gaze = new Vector3()
  const next = new Vector3()
  const startFocus = new Vector3()
  let orbitTarget = false
  let elapsed = 0,
    duration = 0,
    lift = 0,
    turn = 0
  function depart(position: Vector3, focus: Vector3, goal: Vector3, orbit = false) {
    orbitTarget = orbit
    startFocus.copy(focus)
    start.copy(position)
    gaze.subVectors(focus, position)
    const travel = start.distanceTo(goal)
    elapsed = 0
    turn = 0
    duration = orbit ? 1.24 : MathUtils.clamp(0.64 + travel * 0.0049, 0.78, 1.48)
    lift = MathUtils.clamp(travel * 0.392 + 5.5 - Math.max(start.y, goal.y) * 0.29, 0, 26)
  }
  function advance(dt: number, position: Vector3, focus: Vector3, goal: Vector3, target: Vector3) {
    if (elapsed >= duration) return false
    elapsed = Math.min(duration, elapsed + dt)
    const t = MathUtils.smootherstep(elapsed, 0, duration)
    next.subVectors(target, goal)
    const from = Math.atan2(gaze.x, gaze.z)
    // A moving subject can cross the opposite bearing during a flight. Unwrap
    // its new angle relative to the last frame so the camera never reverses.
    const delta = Math.atan2(next.x, next.z) - from - turn
    turn += Math.atan2(Math.sin(delta), Math.cos(delta))
    const yaw = from + turn * t
    if (orbitTarget) {
      // Keep the van in sight while turning from the island's bearing to
      // the driver's. Log distance gives both directions the same zoom rate.
      const fromRadius = gaze.length()
      const toRadius = next.length()
      const radius = Math.exp(MathUtils.lerp(Math.log(fromRadius), Math.log(toRadius), t))
      const pitch = MathUtils.lerp(
        Math.atan2(-gaze.y, Math.hypot(gaze.x, gaze.z)),
        Math.atan2(-next.y, Math.hypot(next.x, next.z)),
        t,
      )
      // Move the off-centre homepage framing with the zoom, so the
      // camera doesn't sweep past the van at intermediate distances.
      const span = toRadius - fromRadius
      const pan = Math.abs(span) < 0.001 ? t : (radius - fromRadius) / span
      focus.lerpVectors(startFocus, target, pan)
      position.setFromSphericalCoords(radius, Math.PI / 2 - pitch, yaw + Math.PI).add(focus)
      return true
    }
    const arc = lift * Math.pow(4 * t * (1 - t), 0.75)
    position.lerpVectors(start, goal, t)
    position.y += arc
    const r = MathUtils.lerp(Math.hypot(gaze.x, gaze.z), Math.hypot(next.x, next.z), t)
    focus
      .set(Math.sin(yaw) * r, MathUtils.lerp(gaze.y, next.y, t) - arc, Math.cos(yaw) * r)
      .add(position)
    return true
  }
  return {
    depart,
    advance,
    cancel: () => {
      elapsed = duration
    },
  }
}
