import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import MessageProvider, { message } from './MessageProvider'

describe('MessageProvider', () => {
  it('closes just the requested message and releases the API on unmount', async () => {
    const { unmount } = render(
      <MessageProvider>
        <div />
      </MessageProvider>,
    )
    let id = ''
    act(() => {
      id = message.success('已保存')
      message.error('加载失败')
    })
    expect(id).toBeTruthy()
    await screen.findByText('已保存')
    act(() => message.close(id))
    await waitFor(() => expect(screen.queryByText('已保存')).toBeNull())
    expect(screen.getByRole('alert').textContent).toBe('加载失败')
    fireEvent.click(screen.getByRole('button', { name: '关闭提示' }))
    await waitFor(() => expect(screen.queryByText('加载失败')).toBeNull())
    unmount()
    expect(message.info('已退出')).toBe('')
  })
})
