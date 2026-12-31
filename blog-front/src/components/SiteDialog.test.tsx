import { Button, Select } from 'antd'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import SiteDialog from './SiteDialog'

describe('SiteDialog', () => {
  it('lets a dropdown close before the dialog, then returns focus to the trigger', async () => {
    const close = vi.fn()
    render(<Button>编辑资料</Button>)
    const trigger = screen.getByRole('button', { name: '编辑资料' })
    trigger.focus()
    const view = render(
      <SiteDialog className="deskDialog" label="资料" onCancel={close}>
        <Select aria-label="类型" options={[{ value: 'text', label: '文本' }]} />
      </SiteDialog>,
    )
    const field = screen.getByRole('combobox')
    fireEvent.mouseDown(field)
    await waitFor(() => expect(field.getAttribute('aria-expanded')).toBe('true'))
    fireEvent.keyDown(field, { key: 'Escape', keyCode: 27 })
    await waitFor(() => expect(field.getAttribute('aria-expanded')).toBe('false'))
    expect(close).not.toHaveBeenCalled()
    fireEvent.keyDown(field, { key: 'Escape', keyCode: 27 })
    expect(close).toHaveBeenCalledOnce()
    view.unmount()
    await waitFor(() => expect(document.activeElement).toBe(trigger))
  })

  it('keeps a busy dialog open on Escape', () => {
    const close = vi.fn()
    render(
      <SiteDialog className="markDialog" label="保存笔记" busy onCancel={close}>
        保存中
      </SiteDialog>,
    )
    fireEvent.keyDown(screen.getByRole('dialog', { name: '保存笔记' }), { key: 'Escape' })
    expect(close).not.toHaveBeenCalled()
  })
})
