import request from '../utils/request'
import type { ApiResponse, Category, Tag } from '../types/api'

export const getAllCategories = (silentError = false) => {
  return request.get<ApiResponse<Category[]>>('/meta/categories', { silentError })
}

export const getAllTags = (silentError = false) => {
  return request.get<ApiResponse<Tag[]>>('/meta/tags', { silentError })
}
