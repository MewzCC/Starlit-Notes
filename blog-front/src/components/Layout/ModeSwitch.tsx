import { Button } from 'antd'
import IslandStamp from './IslandStamp'
import { BookOutlined, CompassOutlined } from '@ant-design/icons'
import { useSettingsStore } from '../../stores/settingsStore'

export default function ModeSwitch({ onSwitch }: { onSwitch: () => void }) {
  const island = useSettingsStore((s) => s.presentation === 'island')
  const target = island ? '经典博客' : '海岛模式'
  return (
    <Button
      type="text"
      className="modeSwitch"
      aria-label={'切换主题，进入' + target}
      title={'切换至' + target}
      onClick={onSwitch}
    >
      {!island && <IslandStamp />}
      {island ? <BookOutlined aria-hidden="true" /> : <CompassOutlined aria-hidden="true" />}
      <span>{target}</span>
    </Button>
  )
}
