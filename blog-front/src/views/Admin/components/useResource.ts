import { useEffect, useState } from 'react'
import { isAxiosError } from 'axios'

export function errorText(error: unknown): string {
  if (isAxiosError(error)) return error.response?.data?.message || '网络请求失败，请稍后重试'
  return error instanceof Error ? error.message : '操作失败，请重试'
}
export function useResource<T>(load: () => Promise<T>) {
  const [data, setData] = useState<T>()
  const [error, setError] = useState('')
  const [version, setVersion] = useState(0)
  const [loading, setLoading] = useState(true)
  useEffect(() => {
    let live = true
    setLoading(true)
    setError('')
    load()
      .then((value) => {
        if (live) setData(value)
      })
      .catch((e) => {
        if (live) setError(errorText(e))
      })
      .finally(() => {
        if (live) setLoading(false)
      })
    return () => {
      live = false
    }
  }, [load, version])
  return { data, loading, error, refresh: () => setVersion((n) => n + 1) }
}
