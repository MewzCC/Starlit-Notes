export const dayDuration = 480
export const wrapHour = (hour: number) => ((hour % 24) + 24) % 24
export const advanceHour = (hour: number, seconds: number) =>
  wrapHour(hour + (seconds * 24) / dayDuration)
export function solarState(hour: number) {
  const angle = ((wrapHour(hour) - 6) / 24) * Math.PI * 2
  const elevation = Math.sin(angle)
  const t = Math.max(0, Math.min(1, (elevation + 0.12) / 0.35))
  const daylight = t * t * (3 - 2 * t)
  const dusk = Math.max(0, 1 - Math.abs(elevation - 0.05) / 0.24)
  // The tilted track leaves readable, oblique shadows even at midday.
  const azimuth = Math.cos(angle)
  const sun = [
    azimuth - 0.49 * elevation,
    Math.max(0.07, elevation * 0.97),
    -0.48 - 0.22 * azimuth,
  ] as const
  const moon = [
    -azimuth + 0.4 * elevation,
    Math.max(0.12, -elevation * 0.9),
    -0.42 + 0.24 * azimuth,
  ] as const
  return { angle, elevation, daylight, night: 1 - daylight, dusk, sun, moon }
}
export type SolarState = ReturnType<typeof solarState>
// Preserve exact minutes selected on a slider through the hour/minute conversion.
export const islandMinutes = (hour: number) => Math.floor(wrapHour(hour) * 60 + 1e-8) % 1440
export function formatIslandTime(hour: number) {
  const minutes = islandMinutes(hour)
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`
}
