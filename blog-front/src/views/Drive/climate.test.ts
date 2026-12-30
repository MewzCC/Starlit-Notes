import { describe, expect, it } from 'vitest'
import { localHour, visibleHoliday } from './useIslandClimate'
import type { Holiday } from '../../api/island'
import { urlToRoute } from '../../utils/routing'
const at = Date.parse('2027-01-01T00:00:00Z')
const holiday: Holiday = {
  id: '1',
  name: '测试',
  decoration: 'spring',
  startsAt: new Date(at).toISOString(),
  startLocal: '2027-01-01T08:00',
  timeZone: 'Asia/Shanghai',
  durationMinutes: 60,
  enabled: true,
  priority: 0,
}
describe('real island climate', () => {
  it('uses IP time zones including fractional offsets and midnight', () => {
    expect(localHour(at, 'Asia/Shanghai')).toBe(8)
    expect(localHour(at, 'Asia/Kathmandu')).toBe(5.75)
    expect(localHour(at, 'UTC')).toBe(0)
  })
  it('ends decorations exactly at expiry and ignores disabled schedules', () => {
    expect(visibleHoliday([holiday], at - 1)).toBeUndefined()
    expect(visibleHoliday([holiday], at)).toBe(holiday)
    expect(visibleHoliday([holiday], at + 3600000)).toBeUndefined()
    expect(visibleHoliday([{ ...holiday, enabled: false }], at)).toBeUndefined()
  })
  it('selects priority then latest start for overlaps', () => {
    const high = { ...holiday, id: '2', priority: 2 }
    const newer = { ...holiday, id: '3', startsAt: new Date(at + 1000).toISOString() }
    expect(visibleHoliday([holiday, high, newer], at + 2000)?.id).toBe('2')
    expect(visibleHoliday([holiday, newer], at + 2000)?.id).toBe('3')
  })
  it('supports direct administration links', () =>
    expect(urlToRoute('?page=admin&tab=holidays')).toEqual({
      name: 'admin',
      params: { tab: 'holidays' },
    }))
})
