import { useCallback, useEffect, useRef, useState } from 'react'
import { markRead, unreadCount } from '../../api/notifications'
import { useUserStore } from '../../stores/userStore'
import { message } from '../Message/MessageProvider'

export function useInbox(owner?: string) {
  const [badge, setBadge] = useState({ owner, count: 0 })
  const [revision, setRevision] = useState(0)
  const generation = useRef(0)
  const refresh = useCallback(async () => {
    if (!owner || document.hidden) return
    const seq = ++generation.current
    try {
      const count = await unreadCount()
      if (seq === generation.current && owner === useUserStore.getState().userInfo?.id)
        setBadge({ owner, count })
    } catch {
      /* Keep the last badge on transient network errors. */
    }
  }, [owner])
  useEffect(() => {
    if (!owner) return
    void refresh()
    const timer = window.setInterval(refresh, 60000)
    window.addEventListener('focus', refresh)
    document.addEventListener('visibilitychange', refresh)
    return () => {
      clearInterval(timer)
      window.removeEventListener('focus', refresh)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [owner, refresh])
  async function read(id?: string) {
    const seq = ++generation.current
    try {
      const count = await markRead(id)
      if (seq === generation.current && owner === useUserStore.getState().userInfo?.id)
        setBadge({ owner, count })
      else if (owner === useUserStore.getState().userInfo?.id) void refresh()
      return true
    } catch {
      message.error('未能更新已读状态，请重试')
      return false
    }
  }
  function reload() {
    void refresh()
    setRevision((value) => value + 1)
  }
  return { count: badge.owner === owner ? badge.count : 0, refresh, read, reload, revision }
}
export type InboxState = ReturnType<typeof useInbox>
