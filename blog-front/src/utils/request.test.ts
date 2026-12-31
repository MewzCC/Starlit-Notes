import { AxiosError } from 'axios'
import { expect, it, vi, afterEach } from 'vitest'
import request from './request'
import { message } from '../components/Message/MessageProvider'
import { useUserStore } from '../stores/userStore'
afterEach(() => vi.restoreAllMocks())

it('clears expired sessions but ignores delayed responses for a different login', async () => {
  const user = { id: 'test', name: 'Test', avatar: '' }
  useUserStore.getState().login('expired-token', user)
  await request.get('/public-content', {
    adapter: async (config) => ({
      data: {},
      status: 200,
      statusText: 'OK',
      headers: { 'x-auth-expired': '1' },
      config,
    }),
  })
  expect(useUserStore.getState().token).toBeNull()
  useUserStore.getState().login('old-token', user)
  await request.get('/public-content', {
    adapter: async (config) => {
      useUserStore.getState().login('new-token', user)
      return { data: {}, status: 200, statusText: 'OK', headers: { 'x-auth-expired': '1' }, config }
    },
  })
  expect(useUserStore.getState().token).toBe('new-token')
  useUserStore.getState().logout()
})

it.each([403, 503])('clears only confirmed expiration on failed requests (%s)', async (status) => {
  useUserStore.getState().login('current-token', { id: 'test', name: 'Test', avatar: '' })
  await expect(
    request.get('/auth/me', {
      silentError: true,
      adapter: async (config) => {
        throw new AxiosError('Failed', 'ERR_BAD_RESPONSE', config, undefined, {
          data: {},
          status,
          statusText: 'Failed',
          headers: status === 403 ? { 'x-auth-expired': '1' } : {},
          config,
        })
      },
    }),
  ).rejects.toThrow('Failed')
  expect(useUserStore.getState().token).toBe(status === 403 ? null : 'current-token')
  useUserStore.getState().logout()
})
it.each([true, false])(
  'keeps failed requests rejectable while optional background reads use silentError=%s',
  async (silentError) => {
    const notify = vi.spyOn(message, 'error')
    vi.spyOn(console, 'error').mockImplementation(() => {})
    await expect(
      request.get('/optional-content', {
        silentError,
        adapter: async (config) => {
          throw new AxiosError('Offline', 'ERR_NETWORK', config)
        },
      }),
    ).rejects.toThrow('Offline')
    if (silentError) expect(notify).not.toHaveBeenCalled()
    else expect(notify).toHaveBeenCalledWith('Offline')
  },
)
