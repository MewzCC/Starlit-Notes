import request from '../utils/request'
import type { ApiResponse } from '../types/api'

export type Decoration = 'spring' | 'christmas' | 'birthday'
export const decorations: Record<Decoration, string> = {
  spring: '春节烟花',
  christmas: '圣诞装饰',
  birthday: '生日场景',
}
export type Holiday = {
  id: string
  name: string
  decoration: Decoration
  startsAt: string
  startLocal: string
  timeZone: string
  durationMinutes: number
  enabled: boolean
  priority: number
}
export type Conditions = {
  status: 'ready' | 'unavailable'
  message?: string
  location?: string
  timeZone?: string
  weather?: 'sunny' | 'cloudy' | 'rain' | 'snow' | 'fog'
  weatherCode: number
  temperature?: number
  windSpeed?: number
  observedAt?: string
  serverNow: string
}
async function unwrap<T>(result: Promise<{ data: ApiResponse<T> }>) {
  const { data } = await result
  if (data.code !== 200) throw new Error(data.message)
  return data.data
}
const options = { silentError: true }
export const getConditions = () =>
  unwrap(request.get<ApiResponse<Conditions>>('/island/environment', options))
export const getActiveHolidays = () =>
  unwrap(request.get<ApiResponse<Holiday[]>>('/island/holidays', options))
export const getHolidays = () =>
  unwrap(request.get<ApiResponse<Holiday[]>>('/admin/holidays', options))
export const saveHoliday = (input: Holiday) =>
  unwrap(
    input.id
      ? request.put<ApiResponse<Holiday>>(
          '/admin/holidays/' + encodeURIComponent(input.id),
          input,
          options,
        )
      : request.post<ApiResponse<Holiday>>('/admin/holidays', input, options),
  )
export const deleteHoliday = (id: string) =>
  unwrap(request.delete<ApiResponse<null>>('/admin/holidays/' + encodeURIComponent(id), options))
