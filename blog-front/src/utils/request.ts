import axios, { type AxiosInstance, type AxiosResponse } from 'axios'
import { message } from '../components/Message/MessageProvider'
import { getVisitorId } from './visitor'
declare module 'axios' {
  interface AxiosRequestConfig {
    silentError?: boolean
  }
}

const service: AxiosInstance = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || '/api',
  timeout: 10000,
  headers: { 'Content-Type': 'application/json' },
})

import { useUserStore } from '../stores/userStore'

if (import.meta.env.DEV && import.meta.env.MODE === 'demo') {
  service.defaults.adapter = async (config) => {
    const { demoAdapter } = await import('../demo/adapter')
    return demoAdapter(config)
  }
}

service.interceptors.request.use(
  (config) => {
    const token = useUserStore.getState().token
    if (token && config.headers) {
      config.headers.Authorization = `Bearer ${token}`
    }
    if (config.headers) {
      config.headers['X-Visitor-Id'] = getVisitorId()
    }
    return config
  },
  (error) => {
    return Promise.reject(error)
  },
)

service.interceptors.response.use(
  (response: AxiosResponse) => {
    clearExpiredSession(response)
    return response
  },
  (error) => {
    if (error.response) clearExpiredSession(error.response)
    if (!error.config?.silentError)
      message.error(error.response?.data?.message || error.message || '请求失败')
    return Promise.reject(error)
  },
)

function clearExpiredSession(response: AxiosResponse) {
  const current = useUserStore.getState()
  if (
    response.headers['x-auth-expired'] === '1' &&
    current.token &&
    response.config.headers.Authorization === `Bearer ${current.token}`
  )
    current.logout()
}

export default service
