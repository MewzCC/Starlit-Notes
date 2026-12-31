import request from '../utils/request'
import type { ApiResponse } from '../types/api'

export type ManagedUser = {
  id: string
  name: string
  email: string
  bio: string | null
  role: 'user' | 'admin'
  status: 'active' | 'disabled'
  createdAt: string
  updatedAt: string
  protected: boolean
}

export const changeUserPassword = (id: string, password: string, confirmPassword: string) =>
  unwrap(
    request.put<ApiResponse<null>>(
      '/admin/users/' + encodeURIComponent(id) + '/password',
      { password, confirmPassword },
      { silentError: true },
    ),
  )
export type UserInput = Pick<ManagedUser, 'name' | 'email' | 'role' | 'status'> & {
  bio: string
  password?: string
}
export type UserQuery = {
  page: number
  pageSize: number
  keyword: string
  role: string
  status: string
}
async function unwrap<T>(promise: Promise<{ data: ApiResponse<T> }>) {
  const { data } = await promise
  if (data.code !== 200) throw new Error(data.message)
  return data.data
}
export const getUsers = (params: UserQuery) =>
  unwrap(
    request.get<ApiResponse<{ list: ManagedUser[]; total: number }>>('/admin/users', {
      params,
      silentError: true,
    }),
  )
export const saveUser = (input: UserInput, id?: string) =>
  unwrap(
    id
      ? request.put<ApiResponse<ManagedUser>>('/admin/users/' + encodeURIComponent(id), input, {
          silentError: true,
        })
      : request.post<ApiResponse<ManagedUser>>('/admin/users', input, { silentError: true }),
  )
