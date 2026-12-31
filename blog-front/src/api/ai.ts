import { isAxiosError } from 'axios'
import request from '../utils/request'
import type { ApiResponse } from '../types/api'

export type AISettings = {
  url: string
  model: string
  contextTokens: number
  enabled: boolean
  hasKey: boolean
  fromEnv: boolean
}
export type AIForm = Pick<AISettings, 'url' | 'model' | 'enabled' | 'contextTokens'> & {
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

export type AssistantMode = 'classic' | 'island'
export type Persona = { role: string; prompt: string }
export type PersonaSettings = {
  personas: Record<AssistantMode, Persona>
  defaults: Record<AssistantMode, Persona>
}
export const getPersonas = () =>
  request.get<ApiResponse<PersonaSettings>>(path + '/personas', { silentError: true })
export const savePersona = (mode: AssistantMode, persona: Persona) =>
  request.put<ApiResponse<Persona>>(path + '/personas/' + mode, persona, { silentError: true })

export function errorMessage(err: unknown) {
  if (isAxiosError(err)) return err.response?.data?.message || '请求失败，请检查网络或稍后重试'
  return err instanceof Error ? err.message : '操作失败，请重试'
}
