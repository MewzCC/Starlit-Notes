import { it, expect } from 'vitest'
import { Vector3 } from 'three'
import { createCameraFlight } from './cameraFlight'
import { podPosition, trackPod } from './marine'
import { podView, vehicleView, viewpoints } from './viewpoints'

it.each([170, 380])('zooms smoothly between homepage and car at radius %s', (r) => {
  const flight = createCameraFlight()
  const home = new Vector3(-32, -3, 28)
  const overview = new Vector3(0.68, 0.85, 0.73).multiplyScalar(r).add(home)
  const car = new Vector3(0, 1.51, 9.81)
  const chase = new Vector3(5.64, 7.37, -11.6).add(car)
  const position = overview.clone(),
    focus = home.clone()
  for (const [goal, target] of [
    [chase, car],
    [overview, home],
  ]) {
    flight.depart(position, focus, goal, true)
    const zoomingIn = goal === chase
    let previous = position.distanceTo(focus)
    for (let i = 0; i < 80; i++) {
      if (!flight.advance(1 / 60, position, focus, goal, target)) break
      const distance = position.distanceTo(focus)
      expect(zoomingIn ? distance <= previous : distance >= previous).toBe(true)
      expect(Math.abs(Math.log(distance / previous))).toBeLessThan(0.1)
      expect(position.y).toBeGreaterThan(7)
      expect(car.distanceTo(focus) / distance).toBeLessThan(0.24)
      previous = distance
    }
    expect(position.distanceTo(goal)).toBeLessThan(1e-6)
    expect(focus.distanceTo(target)).toBeLessThan(1e-6)
  }
})

it('keeps a moving target continuous across the opposite bearing', () => {
  const flight = createCameraFlight()
  const position = new Vector3(0, 3, -24),
    focus = new Vector3(0, 1, 0)
  const goal = new Vector3(0, 3, 24),
    target = new Vector3(0, 1, 0)
  let direction = focus.clone().sub(position),
    peak = 0
  flight.depart(position, focus, goal)
  for (let frame = 0; frame < 90; frame++) {
    target.x = 2 - frame * 0.08
    expect(flight.advance(1 / 60, position, focus, goal, target)).toBe(true)
    if (position.equals(goal)) break
    const next = focus.clone().sub(position)
    expect(direction.angleTo(next)).toBeLessThan(0.22)
    expect(next.length()).toBeGreaterThan(23)
    direction = next
    peak = Math.max(peak, position.y)
  }
  expect(peak).toBeGreaterThan(20)
  expect(position.distanceTo(goal)).toBeLessThan(1e-6)
  expect(focus.distanceTo(target)).toBeLessThan(1e-6)
})
it('interrupts a flight without resetting to its start', () => {
  const flight = createCameraFlight()
  const p = new Vector3(8, 2, 4),
    f = new Vector3(0, 2, 0),
    g = new Vector3(-18, 8, 18),
    t = new Vector3(1, 1, -7)
  flight.depart(p, f, g)
  flight.advance(0.26, p, f, g, t)
  const here = p.clone(),
    looking = f.clone()
  g.set(11, 17, 11)
  flight.depart(p, f, g)
  flight.advance(0, p, f, g, t)
  expect(p.distanceTo(here)).toBeLessThan(1e-6)
  expect(f.distanceTo(looking)).toBeLessThan(1e-6)
  flight.cancel()
  expect(flight.advance(1, p, f, g, t)).toBe(false)
  expect(p).toEqual(here)
})
it('has independent tracking views for the van and the pod', () => {
  expect(viewpoints[vehicleView].name).toBe('环岛旅行车')
  expect(viewpoints[podView].name).toBe('海豚湾')
  expect(viewpoints.filter((v) => v.focus)).toHaveLength(7)
})
it('keeps dolphin position, pitch and camera continuous around each orbit', () => {
  const at = (time: number, i: number) => {
    const point = new Vector3()
    const { pitch } = podPosition(point, time, i)
    return { point, pitch }
  }
  for (let i = 0; i < 3; i++) {
    const launch = 3 - i
    const top = at(launch, i)
    expect(top.point.y).toBeGreaterThan(1)
    expect(top.pitch).toBeCloseTo(0)
    expect(at(launch + 1.5, i).point.y).toBeLessThan(-2)
    expect(top.point.distanceTo(at(launch + 15, i).point)).toBeLessThan(1e-6)
    for (const offset of [-0.691, 0.691, 1.5]) {
      const a = at(launch + offset - 1e-5, i),
        b = at(launch + offset + 1e-5, i)
      expect(a.point.distanceTo(b.point)).toBeLessThan(0.001)
      expect(Math.abs(a.pitch - b.pitch)).toBeLessThan(0.001)
    }
  }
  const start = new Vector3(),
    end = new Vector3()
  trackPod(start, 0)
  trackPod(end, 15)
  expect(start.distanceTo(end)).toBeLessThan(1e-6)
})
