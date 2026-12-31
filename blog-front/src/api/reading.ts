import type { ApiResponse } from '../types/api'
import type { ReadingEntry } from '../stores/readingStore'
import { useUserStore } from '../stores/userStore'
import request from '../utils/request'

export type ReadingMode = 'unset' | 'enabled' | 'paused'
export type ReadingSettings = { mode: ReadingMode; epoch: number }
export type Anchor = {
  schemaVersion: 1
  contentVersion: string
  blockIndex: number
  sourceLine: number
  blockHash: string
  prevHash: string
  nextHash: string
  offsetRatio: number
}
export type Location = { percent: number; anchor: Anchor | null }
export type Position = Location & { revision: number; lastReadAt: string; lastWriteId: string }
export type ArticleState = ReadingSettings & {
  folderIds?: string[]
  later: boolean
  progress: Position | null
}
export type ProgressWrite = Location & {
  epoch: number
  baseRevision: number
  writeId: string
  visitOnly: boolean
}
export type Folder = { id: string; name: string; count: number }
export type FolderList = { items: Folder[]; total: number; ungrouped: number }
export type MonthReadings = { today: string; days: { date: string; count: number }[] }
export type ReadingPage = { items: ReadingEntry[]; nextCursor: string }
export const demoReading = import.meta.env.DEV && import.meta.env.MODE === 'demo'

let session = new AbortController()
export const readingSession = () => session.signal
useUserStore.subscribe((next, prev) => {
  if (next.token !== prev.token || next.userInfo?.id !== prev.userInfo?.id) {
    session.abort()
    session = new AbortController()
  }
})

export async function call<T>(path: string, method = 'GET', data?: unknown, params?: object) {
  const signal = readingSession()
  const res = await request.request<ApiResponse<T>>({
    url: '/reading/' + path,
    method,
    data,
    params,
    signal,
    silentError: true,
  })
  signal.throwIfAborted()
  if (res.data.code !== 200)
    throw Object.assign(new Error(res.data.message), { status: res.data.code })
  return res.data.data
}
const article = (id: string) => 'articles/' + encodeURIComponent(id)
export const readingAPI = {
  folders: () => call<FolderList>('folders'),
  favorites: (folder: string, cursor = '') =>
    call<ReadingPage>('favorites', 'GET', undefined, { folder, cursor }),
  unfavorite: (id: string) => call('favorites/' + encodeURIComponent(id), 'DELETE'),
  saveFolder: (name: string, id?: string) =>
    call<Pick<Folder, 'id' | 'name'>>(id ? 'folders/' + id : 'folders', id ? 'PUT' : 'POST', {
      name,
    }),
  deleteFolder: (id: string) => call('folders/' + id, 'DELETE'),
  membership: (folder: string, id: string, add: boolean) =>
    call('folders/' + folder + '/articles/' + encodeURIComponent(id), add ? 'PUT' : 'DELETE'),
  calendar: (month: string) => call<MonthReadings>('calendar', 'GET', undefined, { month }),
  day: (date: string, cursor = '') =>
    call<ReadingPage>('days/' + date + '/articles', 'GET', undefined, { cursor }),
  settings: () => call<ReadingSettings>('settings'),
  change: (epoch: number, mode: 'enabled' | 'paused', clear = false) =>
    call<ReadingSettings>('settings', 'PUT', { epoch, mode, clear }),
  remove: (epoch: number, id?: string) =>
    call<ReadingSettings>(id ? 'history/' + encodeURIComponent(id) : 'history', 'DELETE', {
      epoch,
      all: id === undefined,
    }),
  list: (tab: 'later' | 'history', cursor = '', unfinished = false) =>
    call<ReadingPage>(tab, 'GET', undefined, { cursor, unfinished, limit: unfinished ? 1 : 20 }),
  state: (id: string) => call<ArticleState>(article(id) + '/state'),
  later: (id: string, add: boolean) =>
    call<{ later: boolean }>('later/' + encodeURIComponent(id), add ? 'PUT' : 'DELETE'),
  save: (id: string, write: ProgressWrite) =>
    call<Position>(article(id) + '/progress', 'PUT', write),
}
