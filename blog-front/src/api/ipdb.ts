import request from '../utils/request'

export type IPPlan = { enabled: boolean; weekly: boolean; hour: number }
export type IPStatus = {
  plan: IPPlan
  versions: { name: string; built: string; digest: string }[]
  running: boolean
  checked: string
  updated: string
  next: string
  failed: boolean
  message: string
}
const path = '/admin/ipdb'
export const readIPStatus = async (signal: AbortSignal) =>
  (await request.get<{ data: IPStatus }>(path, { signal, silentError: true })).data.data
export const saveIPPlan = async (plan: IPPlan) =>
  (await request.put<{ data: IPStatus }>(path, plan)).data.data
export const updateIP = async () =>
  (await request.post<{ data: IPStatus }>(path + '/update')).data.data
