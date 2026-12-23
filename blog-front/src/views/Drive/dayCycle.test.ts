import { expect, it } from 'vitest'
import { advanceHour, solarState, formatIslandTime, dayDuration, islandMinutes } from './dayCycle'
it('advances through midnight and completes a full day in eight minutes', () => {
  expect(advanceHour(23.9, 4)).toBeCloseTo(0.1)
  expect(advanceHour(9, dayDuration)).toBeCloseTo(9)
  expect(formatIslandTime(24.5)).toBe('00:30')
})
it('keeps every slider minute through conversion to hours and back', () => {
  for (let minute = 0; minute < 1440; minute++) expect(islandMinutes(minute / 60)).toBe(minute)
  expect(formatIslandTime(-0.25)).toBe('23:45')
  expect(formatIslandTime(23 + 59 / 60)).toBe('23:59')
})
it('moves shadows across the day and changes to a distinct moon track', () => {
  const morning = solarState(7),
    noon = solarState(12),
    evening = solarState(17)
  expect(morning.sun[0]).toBeGreaterThan(0)
  expect(evening.sun[0]).toBeLessThan(0)
  expect(noon.sun[1]).toBeGreaterThan(morning.sun[1])
  expect(noon.sun[1]).toBeGreaterThan(evening.sun[1])
  expect(solarState(0).moon[1]).toBeGreaterThan(solarState(0).sun[1])
  expect(solarState(0).moon).toEqual(solarState(24).moon)
})
it('has daylight at noon, darkness at midnight and continuous dawn and dusk', () => {
  expect(solarState(12).daylight).toBe(1)
  expect(solarState(0).night).toBe(1)
  expect(solarState(5.99).daylight).toBeLessThan(solarState(6.01).daylight)
  expect(solarState(17.99).daylight).toBeGreaterThan(solarState(18.01).daylight)
  expect(Math.abs(solarState(17.99).daylight - solarState(18.01).daylight)).toBeLessThan(0.04)
})
