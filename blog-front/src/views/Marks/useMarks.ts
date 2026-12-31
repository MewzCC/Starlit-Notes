import { useState, useEffect, useRef, useCallback } from 'react'
import { marksAPI, type Mark, type MarkFilter } from '../../api/marks'
import { readingSession } from '../../api/reading'

export function useMarks({ kind, articleId }: MarkFilter, initial: number) {
  const [items, setItems] = useState<Mark[]>([])
  const [busy, setBusy] = useState(true)
  const [failed, setFailed] = useState(false)
  const [more, setMore] = useState(false)
  const [version, setVersion] = useState(0)
  const refresh = useCallback(() => setVersion((v) => v + 1), [])
  const count = useRef(initial)
  const cursor = useRef('')
  const seq = useRef<symbol>()
  const load = useCallback(
    async (append = false) => {
      const signal = readingSession()
      const token = Symbol()
      seq.current = token
      const current = () => token === seq.current && !signal.aborted
      setBusy(true)
      setFailed(false)
      try {
        const result: Mark[] = []
        let next = append ? cursor.current : ''
        do {
          const page = await marksAPI.list(
            { kind, articleId },
            next,
            initial === Infinity ? 50 : 20,
          )
          if (!current()) return
          result.push(...page.items)
          next = page.nextCursor
        } while (!append && next && result.length < count.current)
        if (append) count.current += result.length
        cursor.current = next
        setMore(!!next)
        setItems((prev) =>
          append
            ? [...prev, ...result.filter((item) => !prev.some((p) => p.id === item.id))]
            : result,
        )
      } catch {
        if (current()) setFailed(true)
      } finally {
        if (current()) setBusy(false)
      }
    },
    [kind, articleId, initial],
  )
  useEffect(() => {
    count.current = initial
    setItems([])
    setMore(false)
  }, [initial, kind, articleId])
  useEffect(() => {
    void load()
    const visible = () => {
      if (!document.hidden) refresh()
    }
    document.addEventListener('visibilitychange', visible)
    window.addEventListener('online', visible)
    return () => {
      seq.current = undefined
      document.removeEventListener('visibilitychange', visible)
      window.removeEventListener('online', visible)
    }
  }, [load, version, refresh])
  return { items, busy, failed, more, refresh, next: () => load(true) }
}
