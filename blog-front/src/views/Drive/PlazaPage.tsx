import { Button } from 'antd'
import { AimOutlined, CheckOutlined } from '@ant-design/icons'
import { useSettingsStore } from '../../stores/settingsStore'
import type { Route } from '../../types/route'
import { travelStops, type StationId } from './island'
import { chapters } from './chapters'
import StationArt from './StationArt'
import IslandHeader from '../../components/Layout/IslandHeader'

type Props = { visits: StationId[]; onNavigate: (route: Route) => void; onOverview: () => void }

export default function PlazaPage({ visits, onNavigate, onOverview }: Props) {
  const enableGuestbook = useSettingsStore((state) => state.enableGuestbook)
  const stops = travelStops.filter((s) => s.id !== 'guestbook' || enableGuestbook)
  const collected = stops.filter((s) => visits.includes(s.id)).length
  return (
    <main className="journalMain plazaPage">
      <IslandHeader station="home" title="我的环岛印章册" label="ISLAND PLAZA">
        <p>在岛上开车经过地标，或从地图停靠，就能盖上这一站的印章。点一下图案可以先去看看。</p>
      </IslandHeader>
      <div className="plazaCounter">
        <span>
          本次旅程{' '}
          <strong>
            {collected} / {stops.length}
          </strong>
        </span>
        <Button type="text" rootClassName="uiAction" className="journalChip" onClick={onOverview}>
          <AimOutlined />
          回到全岛鸟瞰
        </Button>
      </div>
      <div className="stampCollection">
        {stops.map((stop) => (
          <Button
            type="text"
            rootClassName="uiAction"
            key={stop.id}
            aria-label={stop.name + (visits.includes(stop.id) ? '，已盖章' : '，未到站')}
            onClick={() => (stop.id === 'home' ? onOverview() : onNavigate(chapters[stop.id]))}
            data-visited={visits.includes(stop.id)}
          >
            <StationArt id={stop.id} />
            <strong>{stop.name.split(' / ')[0]}</strong>
            <span>{stop.id === 'home' ? '全岛鸟瞰' : stop.name.split(' / ')[1]}</span>
            {visits.includes(stop.id) && (
              <i>
                <CheckOutlined />
                到站
              </i>
            )}
          </Button>
        ))}
      </div>
    </main>
  )
}
