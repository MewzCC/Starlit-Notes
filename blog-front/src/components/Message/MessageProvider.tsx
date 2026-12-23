import { createContext, useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import './message.css'

export type MessageKind = 'info' | 'success' | 'warning' | 'error'

export type MessageOptions = {
  durationMs?: number
}

type MessageItem = {
  id: string
  kind: MessageKind
  text: string
  expiresAt: number
}

type PushFn = (kind: MessageKind, text: string, options?: MessageOptions) => string
type CloseFn = (id: string) => void
type ClearFn = () => void

const MessageContext = createContext<{ push: PushFn; close: CloseFn; clear: ClearFn } | null>(null)

let pushImpl: PushFn | null = null
let closeImpl: CloseFn | null = null
let clearImpl: ClearFn | null = null

export const message = {
  info(text: string, options?: MessageOptions) {
    return pushImpl?.('info', text, options) ?? ''
  },
  success(text: string, options?: MessageOptions) {
    return pushImpl?.('success', text, options) ?? ''
  },
  warning(text: string, options?: MessageOptions) {
    return pushImpl?.('warning', text, options) ?? ''
  },
  error(text: string, options?: MessageOptions) {
    return pushImpl?.('error', text, options) ?? ''
  },
  close(id: string) {
    closeImpl?.(id)
  },
  clear() {
    clearImpl?.()
  },
}

const makeId = () => `${Date.now().toString(36)}-${Math.random().toString(16).slice(2)}`

export default function MessageProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<MessageItem[]>([])

  const close = useCallback((id: string) => {
    setItems((prev) => prev.filter((x) => x.id !== id))
  }, [])

  const clear = useCallback(() => {
    setItems([])
  }, [])

  const push = useCallback<PushFn>((kind, text, options) => {
    const id = makeId()
    const durationMs = options?.durationMs ?? (kind === 'error' ? 4500 : 2600)
    const expiresAt = Date.now() + durationMs

    setItems((prev) => {
      const next = [{ id, kind, text, expiresAt }, ...prev]
      return next.slice(0, 4)
    })

    return id
  }, [])

  useEffect(() => {
    pushImpl = push
    closeImpl = close
    clearImpl = clear

    return () => {
      if (pushImpl === push) pushImpl = null
      if (closeImpl === close) closeImpl = null
      if (clearImpl === clear) clearImpl = null
    }
  }, [push, close, clear])

  useEffect(() => {
    if (items.length === 0) return
    const next = Math.min(...items.map((item) => item.expiresAt))
    const timer = window.setTimeout(
      () => {
        const now = Date.now()
        setItems((previous) => previous.filter((item) => item.expiresAt > now))
      },
      Math.max(0, next - Date.now()),
    )
    return () => window.clearTimeout(timer)
  }, [items])

  const value = useMemo(() => ({ push, close, clear }), [push, close, clear])

  return (
    <MessageContext.Provider value={value}>
      {children}
      <div className="messageHost" aria-live="polite" aria-relevant="additions">
        {items.map((x) => (
          <div
            key={x.id}
            className={`messageToast messageToast${x.kind[0].toUpperCase()}${x.kind.slice(1)}`}
            role={x.kind === 'error' ? 'alert' : 'status'}
          >
            <div className="messageRow">
              <div className="messageBar" aria-hidden="true" />
              <div className="messageText">{x.text}</div>
              <button
                className="messageClose"
                type="button"
                onClick={() => close(x.id)}
                aria-label="关闭提示"
              >
                <span className="messageCloseIcon" aria-hidden="true" />
              </button>
            </div>
          </div>
        ))}
      </div>
    </MessageContext.Provider>
  )
}
