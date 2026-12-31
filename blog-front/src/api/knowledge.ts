import request from '../utils/request'

export type KnowledgeKind = 'article' | 'markdown' | 'faq'
export type KnowledgeDoc = {
  id: string
  title: string
  kind: KnowledgeKind
  enabled: boolean
  count: number
}
export type Passage = { heading: string; text: string; line: number }
export type Reference = Passage &
  Pick<KnowledgeDoc, 'id' | 'title' | 'kind'> & {
    score: number
    publishDate?: string
    category?: string
    cover?: string
  }
export type KnowledgeMemory = {
  bodyReads: number
  sampled: string
  cacheBytes: number
  limitBytes: number
  fullBytes: number
  directoryBytes: number
  cachedDocs: number
  coldDocs: number
  heapBytes: number
  runtimeBytes: number
  rssBytes?: number
}
export type KnowledgeSettings = {
  cacheMiB: number
  size: number
  limit: number
  weights: number[]
  synonyms: string
  rewrite: boolean
}
export type KnowledgeSummary = {
  documents: KnowledgeDoc[]
  chunks: number
  queries: number
  hits: number
  failed: boolean
  synced: string
  settings: KnowledgeSettings
  memory: KnowledgeMemory
}
export type SearchResult = { references: Reference[]; rewrite: string; ms: number }
const base = '/admin/knowledge'
const docs = base + '/documents'
const options = { silentError: true, timeout: 90000 }
export const loadKnowledgeMemory = async (signal: AbortSignal) =>
  (await request.get<{ data: KnowledgeMemory }>(base + '/memory', { silentError: true, signal }))
    .data.data
export const loadKnowledge = async () =>
  (await request.get<{ data: KnowledgeSummary }>(base, options)).data.data
export const previewDocument = async (id: string) =>
  (
    await request.get<{ data: { content: string; chunks: Passage[] } }>(
      docs + '/' + encodeURIComponent(id),
      options,
    )
  ).data.data
export const saveDocument = (
  doc: Pick<KnowledgeDoc, 'id' | 'kind' | 'enabled'> & { title?: string; content?: string },
) => request.post(docs, doc, options)
export const deleteDocument = (id: string) =>
  request.delete(docs + '/' + encodeURIComponent(id), options)
export const syncKnowledge = (force: boolean) => request.post(base + '/sync', { force }, options)
export const saveRetrieval = (settings: KnowledgeSettings) =>
  request.put(base + '/settings', settings, options)
export const testRetrieval = async (question: string) =>
  (await request.post<{ data: SearchResult }>(base + '/search', { question }, options)).data.data
