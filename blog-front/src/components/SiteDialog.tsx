import { dialogKeyboard, useDialogReturnFocus } from './dialogKeyboard'
import { Modal } from 'antd'
import { forwardRef, type ReactNode } from 'react'

type Props = {
  label: string
  className: string
  children: ReactNode
  onCancel: () => void
  busy?: boolean
  maskClosable?: boolean
  alert?: boolean
}

// Keep inherited page tokens and stay inside the fullscreen reader.
const SiteDialog = forwardRef<HTMLDivElement, Props>(function SiteDialog(
  { label, className, children, onCancel, busy, maskClosable = false, alert },
  ref,
) {
  useDialogReturnFocus(true)
  // Sticky reading tools and page turns create stacking contexts below the navigation.
  const host = document.querySelector<HTMLElement>(
    '.noteModal, .islandBook__binding, .classicPages',
  )
  return (
    <Modal
      open
      getContainer={host || false}
      rootClassName={alert ? 'siteDialog readingShelf' : 'siteDialog'}
      title={label}
      classNames={{ header: 'uiDialogLabel' }}
      width="fit-content"
      centered
      footer={null}
      closable={false}
      keyboard={!busy}
      wrapProps={dialogKeyboard(onCancel, busy)}
      maskClosable={maskClosable && !busy}
      onCancel={() => {
        if (!busy) onCancel()
      }}
      transitionName=""
      maskTransitionName=""
    >
      <div
        ref={ref}
        className={className}
        aria-busy={busy}
        role={alert ? 'alertdialog' : undefined}
        aria-label={alert ? label : undefined}
        data-site-dialog=""
      >
        {children}
      </div>
    </Modal>
  )
})
export default SiteDialog
