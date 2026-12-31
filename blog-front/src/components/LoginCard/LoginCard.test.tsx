import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import LoginCard from './LoginCard'

describe('LoginCard', () => {
  it('calls onSubmit', async () => {
    let called = false

    render(
      <LoginCard
        value={{ account: '', password: '' }}
        submitting={false}
        banner={null}
        onChange={() => undefined}
        onSubmit={() => {
          called = true
        }}
      />,
    )

    fireEvent.submit(screen.getByRole('button', { name: '登录' }))
    await waitFor(() => expect(called).toBe(true))
  })
})
