import request from '../utils/request'
import type { ApiResponse } from '../types/api'

export type NoticeKind =
  | 'comment'
  | 'reply'
  | 'article_like'
  | 'comment_like'
  | 'approved'
  | 'rejected'
  | 'draft'
  | 'guest'
  | 'report'
export type NoticeFilter = 'all' | 'comments' | 'likes' | 'review' | 'admin' | 'unread'
export interface Notice {
  id: string
  kind: NoticeKind
  actor: string
  avatar: string
  articleId: string
  title: string
  cover: string
  commentId: string
  parentId: string
  content: string
  quote: string
  createdAt: string
  unread: boolean
}

export async function fetchNotifications(filter: NoticeFilter, preview: boolean, before?: string) {
  const { data } = await request.get<ApiResponse<{ items: Notice[]; more: boolean }>>(
    '/notifications',
    { params: { filter, preview: preview ? 1 : 0, before }, silentError: true },
  )
  if (data.code !== 200) throw Error(data.message)
  return data.data
}
export async function unreadCount() {
  const { data } = await request.get<ApiResponse<number>>('/notifications/unread', {
    silentError: true,
  })
  if (data.code !== 200) throw Error(data.message)
  return data.data
}
export async function markRead(id?: string) {
  const { data } = await request.post<ApiResponse<number>>(
    '/notifications/read',
    id ? { id } : { all: true },
    { silentError: true },
  )
  if (data.code !== 200) throw Error(data.message)
  return data.data
}
