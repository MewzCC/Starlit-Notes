import request from '../utils/request'
import type { ApiResponse } from '../types/api'

export type AISettings = {
  url: string
  model: string
  enabled: boolean
  hasKey: boolean
  fromEnv: boolean
}
export type AIForm = Pick<AISettings, 'url' | 'model' | 'enabled'> & {
  apiKey: string
  clearKey: boolean
}
const options = { silentError: true, timeout: 95000 }
const path = '/admin/ai'
export const getAI = () => request.get<ApiResponse<AISettings>>(path, { silentError: true })
export const saveAI = (form: AIForm) =>
  request.put<ApiResponse<AISettings>>(path, form, { silentError: true })
export const getModels = (form: AIForm) =>
  request.post<ApiResponse<string[]>>(path + '/models', form, options)
export const testAI = (form: AIForm) =>
  request.post<ApiResponse<{ latencyMs: number; streaming: boolean }>>(
    path + '/test',
    form,
    options,
  )
