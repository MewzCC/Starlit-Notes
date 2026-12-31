import { CloseOutlined } from '@ant-design/icons'
import { Button, message as antMessage } from 'antd'
import { useLayoutEffect, type ReactNode } from 'react'
import './message.css'

export type MessageKind = 'info' | 'success' | 'warning' | 'error'
export type MessageOptions = { durationMs?: number }

let current: ReturnType<typeof antMessage.useMessage>[0] | undefined
let sequence = 0

function notify(kind: MessageKind) {
  return (text: string, options?: MessageOptions) => {
    const api = current
    if (!api) return ''
    const key = `message-${++sequence}`
    const durationMs = options?.durationMs ?? (kind === 'error' ? 4500 : 2600)
    api.open({
      key,
      type: kind,
      duration: durationMs / 1000,
      className: 'siteMessage',
      content: (
        <>
          <span role={kind === 'error' ? 'alert' : 'status'}>{text}</span>
          <Button
            type="text"
            size="small"
            aria-label="关闭提示"
            icon={<CloseOutlined />}
            onClick={() => api.destroy(key)}
          />
        </>
      ),
    })
    return key
  }
}

export const message = {
  info: notify('info'),
  success: notify('success'),
  warning: notify('warning'),
  error: notify('error'),
  close(id: string) {
    current?.destroy(id)
  },
  clear() {
    current?.destroy()
  },
}

export default function MessageProvider({ children }: { children: ReactNode }) {
  const [api, holder] = antMessage.useMessage({
    maxCount: 4,
    getContainer: () => (document.fullscreenElement as HTMLElement | null) ?? document.body,
  })
  useLayoutEffect(() => {
    current = api
    return () => {
      if (current === api) current = undefined
    }
  }, [api])
  return (
    <>
      {holder}
      {children}
    </>
  )
}
