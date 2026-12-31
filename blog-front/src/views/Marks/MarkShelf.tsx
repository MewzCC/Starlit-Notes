import { useEffect, useState, useRef } from 'react'
import { kinds, type Kind, type Mark, type MarkFilter } from '../../api/marks'
import { useReadingStore } from '../../stores/readingStore'
import type { Route } from '../../types/route'
import { MarkCards, MarkEditor, type EditMark } from './MarkPanel'
import { useMarks } from './useMarks'

export default function MarkShelf({
  onNavigate,
  island,
}: {
  onNavigate: (r: Route) => void
  island: boolean
}) {
  const saved = useRef(useReadingStore.getState().marksReturn)
  const [filter, setFilter] = useState<MarkFilter>(saved.current?.filter ?? {})
  const [initial, setInitial] = useState(saved.current?.count || 20)
  const [editing, edit] = useState<EditMark>()
  const { items, busy, failed, more, refresh, next } = useMarks(filter, initial)
  useEffect(() => {
    if (!saved.current || busy || failed) return
    if (!island) window.scrollTo(0, saved.current.top)
    saved.current = undefined
    useReadingStore.setState({ marksReturn: undefined })
  }, [busy, failed, island])
  function open(m: Mark) {
    useReadingStore.setState({
      markTarget: { articleId: m.articleId, id: m.id },
      marksReturn: { filter, count: items.length, top: window.scrollY },
      resume: null,
    })
    onNavigate({ name: 'article', params: { id: m.articleId } })
  }
  function change(next: MarkFilter) {
    setInitial(20)
    setFilter(next)
  }
  return (
    <section className="markShelf" aria-label="我的标注">
      <div className="markActions">
        <button aria-pressed={!filter.kind} onClick={() => change({ ...filter, kind: undefined })}>
          全部
        </button>
        {(Object.keys(kinds) as Kind[]).map((kind) => (
          <button
            key={kind}
            aria-pressed={filter.kind === kind}
            onClick={() => change({ ...filter, kind })}
          >
            {kinds[kind]}
          </button>
        ))}
      </div>
      {filter.articleId && (
        <button className="markFilter" onClick={() => change({ kind: filter.kind })}>
          仅看本篇 · 显示所有文章 ×
        </button>
      )}
      {failed ? (
        <p role="alert">
          标注加载失败 <button onClick={refresh}>重试</button>
        </p>
      ) : (
        !busy &&
        !items.length && (
          <div className="shelfEmpty">
            <h2>暂无{filter.kind ? kinds[filter.kind] : '标注'}</h2>
            <p>在文章段落旁添加书签，或选中文字添加高亮与私人笔记。</p>
          </div>
        )
      )}
      <MarkCards
        items={items}
        open={open}
        edit={edit}
        filter={filter.articleId ? undefined : (articleId) => change({ ...filter, articleId })}
      />
      {busy ? <p role="status">正在读取标注…</p> : more && <button onClick={next}>加载更多</button>}
      {editing && (
        <MarkEditor
          edit={editing}
          close={() => edit(undefined)}
          done={() => {
            edit(undefined)
            refresh()
          }}
        />
      )}
    </section>
  )
}
