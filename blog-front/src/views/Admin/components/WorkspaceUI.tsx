import SiteDialog from '../../../components/SiteDialog'
import { Button } from 'antd'
import { type ReactNode } from 'react'
import { CloseOutlined } from '@ant-design/icons'
export function LoadingState({ error, retry }: { error: string; retry: () => void }) {
  return error ? (
    <div role="alert" className="deskEmpty">
      {error}{' '}
      <Button type="text" rootClassName="uiAction" onClick={retry}>
        重新加载
      </Button>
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
  return (
    <SiteDialog label={title} className="deskDialog" onCancel={close} maskClosable>
      <section>
        <header>
          <h3>{title}</h3>
          <Button type="text" rootClassName="uiAction" onClick={close} aria-label="关闭">
            <CloseOutlined />
          </Button>
        </header>
        {children}
      </section>
    </SiteDialog>
  )
}
