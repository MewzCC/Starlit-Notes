import { call, type Anchor } from './reading'
export const kinds = { bookmark: '段落书签', highlight: '文字高亮', note: '私人笔记' } as const
export const colors = { gold: '金黄', mint: '薄荷', rose: '玫瑰', blue: '天蓝' } as const
export type Color = keyof typeof colors
export type Kind = keyof typeof kinds
export type MarkAnchor = Anchor & {
  excerpt: string
  start: number
  end: number
  exact: string
  prefix: string
  suffix: string
}
export type Mark = {
  id: string
  articleId: string
  kind: Kind
  title: string
  availability: 'available' | 'hidden' | 'deleted'
  anchor: MarkAnchor | null
  revision: number
  updatedAt: string
  color: Color | ''
  noteText: string
}
export type MarkFilter = { kind?: Kind; articleId?: string; id?: string }
export type MarkPage = { items: Mark[]; nextCursor: string }
export type MarkDraft = Pick<
  Mark,
  'kind' | 'articleId' | 'anchor' | 'noteText' | 'color' | 'id' | 'revision'
>
export const marksAPI = {
  list: (filter: MarkFilter, cursor = '', limit = 20) =>
    call<MarkPage>('marks', 'GET', undefined, { ...filter, cursor, limit }),
  save: ({ id, revision, kind, articleId, anchor, color, noteText }: MarkDraft) =>
    call<{ id: string; revision: number }>(
      revision ? 'marks/' + id : 'marks',
      revision ? 'PUT' : 'POST',
      { id, revision, kind, articleId, anchor, color, noteText },
    ),
  remove: ({ id, revision }: Mark) => call('marks/' + id, 'DELETE', { revision }),
}
