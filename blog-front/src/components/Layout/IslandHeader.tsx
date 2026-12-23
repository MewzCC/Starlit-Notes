import type { ReactNode } from 'react'
import StationArt from '../../views/Drive/StationArt'
import type { StationId } from '../../views/Drive/island'
import { CompassOutlined } from '@ant-design/icons'

type Props = {
  station: StationId
  label: string
  title: ReactNode
  children?: ReactNode
}

export default function IslandHeader({ station, label, title, children }: Props) {
  return (
    <header className="islandHeader">
      <div>
        <div className="islandKicker">
          <CompassOutlined aria-hidden="true" />
          {label}
        </div>
        <h1>{title}</h1>
        {children}
      </div>
      <div className="islandFigure" aria-hidden="true">
        <span className="islandOrbit" />
        <StationArt id={station} />
      </div>
    </header>
  )
}
