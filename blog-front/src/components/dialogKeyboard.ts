import { useLayoutEffect, type KeyboardEvent } from 'react'

// Ant's popup portal can stay mounted after a Select or DatePicker closes.
// Let an open popup handle Escape, then close only the dialog that owns focus.
export function dialogKeyboard(close: () => void, busy = false) {
  return {
    onKeyDown(event: KeyboardEvent<HTMLElement>) {
      if (event.key !== 'Escape' || event.nativeEvent.isComposing || event.defaultPrevented) return
      const target = event.target as HTMLElement
      if (target.closest('.ant-modal-wrap') !== event.currentTarget) return
      if (event.currentTarget.querySelector('.ant-select-open, .ant-picker-open')) return
      event.stopPropagation()
      if (!busy) close()
    },
  }
}

// These dialogs unmount directly, before Modal's exit animation can restore focus.
export function useDialogReturnFocus(open: boolean) {
  useLayoutEffect(() => {
    if (!open) return
    const trigger = document.activeElement
    if (!(trigger instanceof HTMLElement) || trigger === document.body) return
    return () => {
      queueMicrotask(() => {
        if (document.activeElement === document.body && trigger.isConnected)
          trigger.focus({ preventScroll: true })
      })
    }
  }, [open])
}
