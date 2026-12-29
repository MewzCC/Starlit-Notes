import { useState } from 'react'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import TagPicker from './TagPicker'
import { adminMetadata } from '../../api/meta'

vi.mock('../../api/meta', () => ({
  adminMetadata: {
    tags: {
      list: vi.fn(async () => ({ data: { code: 200, data: [{ name: 'Go', count: 0 }] } })),
      create: vi.fn(async (name: string) => ({ data: { code: 200, data: { name } } })),
    },
  },
  getAllTags: vi.fn(async () => ({ data: { code: 200, data: [] } })),
}))

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

function Picker({ admin = true }: { admin?: boolean }) {
  const [tags, setTags] = useState<string[]>([])
  return <TagPicker tags={tags} canPublish={admin} onChange={setTags} />
}

it('selects empty managed tags and registers only new names after IME composition', async () => {
  render(<Picker />)
  const input = screen.getByLabelText('标签')
  await screen.findByText('# Go')
  fireEvent.change(input, { target: { value: 'go，Go, 海边 ' } })
  fireEvent.compositionStart(input)
  fireEvent.keyDown(input, { key: 'Enter' })
  expect(adminMetadata.tags.create).not.toHaveBeenCalled()
  fireEvent.compositionEnd(input)
  fireEvent.keyDown(input, { key: 'Enter' })
  expect(adminMetadata.tags.create).toHaveBeenCalledExactlyOnceWith('海边')
  await screen.findByLabelText('移除标签 海边')
  fireEvent.keyDown(input, { key: 'Backspace' })
  fireEvent.click(screen.getByLabelText('移除标签 Go'))
  fireEvent.click(await screen.findByText('# 海边'))
  expect(adminMetadata.tags.create).toHaveBeenCalledTimes(1)
})

it('keeps pending text in the draft on blur without creating remote tags', async () => {
  render(<Picker />)
  await screen.findByText('# Go')
  const input = screen.getByLabelText('标签')
  fireEvent.change(input, { target: { value: '旅行,旅行，散步' } })
  fireEvent.blur(input)
  expect(screen.getAllByLabelText(/^移除标签/)).toHaveLength(2)
  expect(adminMetadata.tags.create).not.toHaveBeenCalled()
})

it('keeps local writers out of the admin API', async () => {
  render(<Picker admin={false} />)
  const input = screen.getByLabelText('标签')
  fireEvent.change(input, { target: { value: '手记' } })
  fireEvent.click(screen.getByLabelText('添加标签'))
  await screen.findByLabelText('移除标签 手记')
  expect(adminMetadata.tags.list).not.toHaveBeenCalled()
  expect(adminMetadata.tags.create).not.toHaveBeenCalled()
})
