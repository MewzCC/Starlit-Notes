import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import '@testing-library/jest-dom/vitest'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import UserManager from './UserManager'
import { getUsers, saveUser, changeUserPassword, type ManagedUser } from '../../../api/adminUsers'

vi.mock('../../../api/adminUsers', () => ({
  getUsers: vi.fn(),
  saveUser: vi.fn(),
  changeUserPassword: vi.fn(),
}))
const user: ManagedUser = {
  id: 'customer',
  name: '测试客户',
  email: 'customer@example.test',
  bio: '简介',
  role: 'user',
  status: 'active',
  protected: false,
  createdAt: '2026-12-01T00:00:00Z',
  updatedAt: '2026-12-01T00:00:00Z',
}
beforeEach(() => {
  vi.resetAllMocks()
  HTMLDialogElement.prototype.showModal = vi.fn(function (this: HTMLDialogElement) {
    this.setAttribute('open', '')
  })
  HTMLDialogElement.prototype.close = vi.fn(function (this: HTMLDialogElement) {
    this.removeAttribute('open')
  })
  vi.mocked(getUsers).mockResolvedValue({ list: [user], total: 1 })
  vi.mocked(saveUser).mockResolvedValue(user)
})
describe('用户管理', () => {
  it('validates password confirmation and retries failures without changing profile data', async () => {
    vi.mocked(changeUserPassword)
      .mockRejectedValueOnce(new Error('修改失败'))
      .mockResolvedValueOnce(null)
    render(<UserManager />)
    fireEvent.click(await screen.findByRole('button', { name: '修改密码 测试客户' }))
    const password = screen.getByLabelText('新密码', { exact: true })
    const confirmation = screen.getByLabelText('确认新密码', { exact: true })
    const save = screen.getByRole('button', { name: '确认修改密码' })
    expect(save).toBeDisabled()
    fireEvent.change(password, { target: { value: 'new-password' } })
    fireEvent.change(confirmation, { target: { value: 'mismatch-password' } })
    fireEvent.click(screen.getByRole('checkbox'))
    fireEvent.click(save)
    expect(await screen.findByRole('alert')).toHaveTextContent('两次输入的密码不一致')
    expect(changeUserPassword).not.toHaveBeenCalled()
    fireEvent.change(confirmation, { target: { value: 'new-password' } })
    expect(save).toBeDisabled()
    fireEvent.click(screen.getByRole('checkbox'))
    fireEvent.click(save)
    expect(await screen.findByRole('alert')).toHaveTextContent('修改失败')
    fireEvent.click(save)
    await screen.findByText('密码已修改')
    expect(changeUserPassword).toHaveBeenLastCalledWith('customer', 'new-password', 'new-password')
    expect(saveUser).not.toHaveBeenCalled()
    expect(screen.queryByLabelText('新密码', { exact: true })).toBeNull()
  })
  it('requires confirmation for access changes and preserves input after a failed save', async () => {
    vi.mocked(saveUser).mockRejectedValueOnce(new Error('保存失败'))
    render(<UserManager />)
    fireEvent.click(await screen.findByRole('button', { name: '管理用户 测试客户' }))
    fireEvent.change(screen.getByRole('combobox', { name: '账号状态' }), {
      target: { value: 'disabled' },
    })
    const save = screen.getByRole('button', { name: '保存修改' })
    expect(save).toBeDisabled()
    fireEvent.click(screen.getByRole('checkbox'))
    fireEvent.click(save)
    expect(await screen.findByRole('alert')).toHaveTextContent('保存失败')
    expect(screen.getByRole('combobox', { name: '账号状态' })).toHaveValue('disabled')
    fireEvent.click(save)
    await screen.findByText('用户已更新')
    expect(saveUser).toHaveBeenLastCalledWith(
      expect.objectContaining({ status: 'disabled' }),
      'customer',
    )
  })
  it('protects administrator email, role and status', async () => {
    vi.mocked(getUsers).mockResolvedValue({
      list: [{ ...user, protected: true, role: 'admin' }],
      total: 1,
    })
    render(<UserManager />)
    fireEvent.click(await screen.findByRole('button', { name: '管理用户 测试客户' }))
    expect(screen.getByRole('textbox', { name: '登录邮箱' })).toBeDisabled()
    expect(screen.getByRole('combobox', { name: '角色' })).toBeDisabled()
    expect(screen.getByRole('combobox', { name: '账号状态' })).toBeDisabled()
    fireEvent(screen.getByRole('dialog'), new Event('cancel', { bubbles: true, cancelable: true }))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(saveUser).not.toHaveBeenCalled()
  })
  it('searches and filters on the server and allows retry after a list failure', async () => {
    vi.mocked(getUsers).mockRejectedValueOnce(new Error('网络中断'))
    render(<UserManager />)
    await screen.findByText('网络中断')
    fireEvent.click(screen.getByRole('button', { name: '重新加载' }))
    await screen.findByRole('button', { name: '管理用户 测试客户' })
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'customer@example.test' } })
    fireEvent.click(screen.getByRole('button', { name: '搜索' }))
    await waitFor(() =>
      expect(getUsers).toHaveBeenLastCalledWith(
        expect.objectContaining({ keyword: 'customer@example.test', page: 1 }),
      ),
    )
    fireEvent.change(screen.getByRole('combobox', { name: '筛选状态' }), {
      target: { value: 'disabled' },
    })
    await waitFor(() =>
      expect(getUsers).toHaveBeenLastCalledWith(
        expect.objectContaining({ status: 'disabled', page: 1 }),
      ),
    )
  })
})
