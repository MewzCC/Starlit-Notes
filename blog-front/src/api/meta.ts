import request from '../utils/request'
import type { ApiResponse, Category, Tag } from '../types/api'

export const getAllCategories = (silentError = false) => {
  return request.get<ApiResponse<Category[]>>('/meta/categories', { silentError })
}

export const getAllTags = (silentError = false) => {
  return request.get<ApiResponse<Tag[]>>('/meta/tags', { silentError })
}

function management<T extends Category | Tag>(path: string) {
  const options = { silentError: true }
  const item = (id: string) => path + '/' + encodeURIComponent(id)
  return {
    list: () => request.get<ApiResponse<T[]>>(path, options),
    create: (name: string) => request.post<ApiResponse<T>>(path, { name }, options),
    rename: (id: string, name: string) =>
      request.put<ApiResponse<null>>(item(id), { name }, options),
    remove: (id: string, moveTo?: string) =>
      request.delete<ApiResponse<null>>(item(id), {
        ...options,
        params: moveTo ? { moveTo } : undefined,
      }),
  }
}
export const adminMetadata = {
  categories: management<Category>('/admin/categories'),
  tags: management<Tag>('/admin/tags'),
}
export const getAdminCategories = adminMetadata.categories.list
