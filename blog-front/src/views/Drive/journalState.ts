import { createContext, useContext, useEffect, useState } from 'react'
import type { Route } from '../../types/route'

type JournalMemory = {
  values: Map<string, unknown>
  backward: boolean
  page: Route['name']
}

// Keep controls and paged lists until the journal closes, never mounted pages
// or their WebGL renderers. Classic pages have their own ordinary React state.
export const JournalContext = createContext<JournalMemory | null>(null)

export function useJournalState<T>(key: string, initial: T) {
  const memory = useContext(JournalContext)?.values
  const [value, setValue] = useState<T>(() => (memory?.has(key) ? (memory.get(key) as T) : initial))
  useEffect(() => {
    memory?.set(key, value)
  }, [key, value, memory])
  return [value, setValue] as const
}
