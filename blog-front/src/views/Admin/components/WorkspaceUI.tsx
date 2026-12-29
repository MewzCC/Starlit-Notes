import { useEffect, useRef, type ReactNode } from 'react'
import { CloseOutlined } from '@ant-design/icons'
export function LoadingState({ error, retry }: { error: string; retry: () => void }) {
  return error ? (
    <div role="alert" className="deskEmpty">
      {error} <button onClick={retry}>重新加载</button>
    </div>
  ) : (
    <div className="deskLoading" role="status" aria-label="加载中" />
  )
}
export function DeskDialog({
  title,
  close,
  children,
}: {
  title: string
  close: () => void
  children: ReactNode
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const el = ref.current!
    el.showModal()
    return () => el.close()
  }, [])
  return (
    <dialog
      className="deskDialog"
      ref={ref}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
      onClick={(e) => {
        if (e.target === ref.current) close()
      }}
    >
      <section>
        <header>
          <h3>{title}</h3>
          <button onClick={close} aria-label="关闭">
            <CloseOutlined />
          </button>
        </header>
        {children}
      </section>
    </dialog>
  )
}
