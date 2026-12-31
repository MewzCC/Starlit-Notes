import type { Route } from '../../types/route'
import type { StationId } from '../Drive/island'
import DriveHome from '../Drive/DriveHome'

export type HomePageProps = {
  onNavigate: (route: Route) => void
  onOpenAuth: () => void
  unread?: number
  reading?: boolean
  landOnLoad?: boolean
  onDarkChange?: (dark: boolean) => void
  onVisits?: (ids: StationId[]) => void
  mapRequest?: number
  overviewRequest?: number
}
export default function HomePage(props: HomePageProps) {
  return <DriveHome {...props} />
}
