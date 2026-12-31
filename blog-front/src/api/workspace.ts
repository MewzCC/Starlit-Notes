import request from '../utils/request'
import type {
  ApiResponse,
  ArticleDetail,
  ArticleSummary,
  ArticleListResponse,
  CreateArticleRequest,
} from '../types/api'

export type Asset = {
  id: string
  name: string
  url: string
  size: number
  width: number
  height: number
  createdAt: string
  uses: number
}
export type DashboardData = {
  posts: number
  views: number
  likes: number
  favorites: number
  comments: number
  trend: { day: string; views: number }[]
  categories: { name: string; count: number }[]
  top: ArticleSummary[]
  recent: { id: string; author: string; text: string; title: string }[]
}
const options = { silentError: true }
export type OperationLog = {
  id: string
  createdAt: string
  userId: string
  visitorId: string
  actor: string
  action: string
  content: string
  endpoint: string
  source: string
  ip: string
  location: string
  estimate?: {
    location: string
    source?: string
    network?: string
    provider?: string
    alternative?: string
  }
  userAgent: string
  status: number
}
export const getLogs = (params: {
  page: number
  keyword: string
  actor: string
  result: string
  start?: string
  end?: string
}) =>
  unwrap(
    request.get<ApiResponse<{ list: OperationLog[]; total: number }>>('/admin/logs', {
      ...options,
      params,
    }),
  )
async function unwrap<T>(result: Promise<{ data: ApiResponse<T> }>) {
  const { data } = await result
  if (data.code !== 200) throw new Error(data.message)
  return data.data
}
export const getDashboard = () =>
  unwrap(request.get<ApiResponse<DashboardData>>('/admin/dashboard', options))
export const getImages = () => unwrap(request.get<ApiResponse<Asset[]>>('/admin/images', options))
export const deleteImage = (id: string) =>
  unwrap(request.delete<ApiResponse<null>>('/admin/images/' + id, options))
export const uploadImage = (file: File) => {
  const body = new FormData()
  body.append('file', file)
  return unwrap(
    request.post<ApiResponse<Asset>>('/admin/images', body, {
      ...options,
      headers: { 'Content-Type': 'multipart/form-data' },
      timeout: 60000,
    }),
  )
}
export const getPosts = (params: {
  keyword: string
  status: string
  page: number
  pageSize: number
}) => unwrap(request.get<ApiResponse<ArticleListResponse>>('/admin/posts', { ...options, params }))
const path = (id: string) => '/admin/articles/' + encodeURIComponent(id)
export const getPost = (id: string) =>
  unwrap(request.get<ApiResponse<ArticleDetail>>(path(id), options))
export const updatePost = (id: string, input: CreateArticleRequest) =>
  request.put<ApiResponse<ArticleDetail>>(path(id), input)
export const changePost = (
  id: string,
  action: 'unpublish' | 'approve' | 'delete' | 'pin' | 'unpin',
) =>
  unwrap(
    action === 'delete'
      ? request.delete<ApiResponse<null>>(path(id), options)
      : request.post<ApiResponse<null>>(path(id) + '/' + action, {}, options),
  )
