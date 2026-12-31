import { Button } from 'antd'
import { flushSync } from 'react-dom'
import { SunOutlined, MoonOutlined } from '@ant-design/icons'
import { useSettingsStore } from '../../stores/settingsStore'
export default function NoteTheme() {
  const { theme, setTheme } = useSettingsStore()
  const dark =
    theme === 'dark' || (theme === 'system' && matchMedia('(prefers-color-scheme: dark)').matches)
  const switchLight = () => {
    const change = () => setTheme(dark ? 'light' : 'dark')
    if (!document.startViewTransition || matchMedia('(prefers-reduced-motion: reduce)').matches)
      return change()
    document.startViewTransition(() => flushSync(change))
  }
  return (
    <Button type="text" className="noteTheme" aria-label="切换明暗模式" onClick={switchLight}>
      {dark ? <MoonOutlined /> : <SunOutlined />}
    </Button>
  )
}
