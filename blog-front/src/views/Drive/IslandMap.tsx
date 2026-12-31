import { Button } from 'antd'
import { islandSize, type IslandTelemetry, type StationId } from './island'

const x = (value: number) => 50 + (value / islandSize.width) * 88
const z = (value: number) => 50 + (value / islandSize.depth) * 88
// Offset nearby markers and connect them to the exact parking coordinates.
const labels: Record<StationId, [number, number]> = {
  about: [23, 32],
  work: [65, 32],
  notes: [64, 67],
  guestbook: [23, 67],
  home: [41, 49.5],
  tag: [86, 49.5],
  category: [36, 13],
  search: [74, 13],
  archive: [41, 87],
}

type MapStation = { id: StationId; name: string; x: number; z: number; color: string }

export default function IslandMap({
  telemetry,
  stations,
  onTravel,
}: {
  telemetry: IslandTelemetry
  stations: readonly MapStation[]
  onTravel?: (id: StationId) => void
}) {
  const detailed = !!onTravel
  return (
    <div className="drift__chart">
      <svg
        viewBox="0 0 100 100"
        role="img"
        aria-label={
          detailed
            ? '扩展岛屿全图，包含外围道路、森林、营地、海港及岛民位置'
            : '岛屿小地图与车辆实时位置'
        }
      >
        <path
          d="M1 17Q2 5 14 4L34 6Q44 2 59 5L80 4Q96 4 98 18L96 42L99 67Q97 87 90 93L67 95L43 94Q15 100 6 91L3 73Q0 59 4 36Z"
          className="drift__map-island"
        />
        {!!telemetry.snowCover && (
          <path
            d="M1 17Q2 5 14 4L34 6Q44 2 59 5L80 4Q96 4 98 18L96 42L99 67Q97 87 90 93L67 95L43 94Q15 100 6 91L3 73Q0 59 4 36Z"
            fill="var(--drift-paper)"
            opacity={telemetry.snowCover}
          />
        )}
        <path
          d="M16 17H84V83H16Z M35 34H65V66H35Z M50 17V83 M16 50H84"
          className="drift__map-road"
        />
        <path
          d="M16 17H84V83H16Z M35 34H65V66H35Z M50 17V83 M16 50H84"
          fill="none"
          stroke="#ffffff8c"
          strokeWidth=".48"
          strokeDasharray="1.8 1.6"
        />
        <ellipse cx="25" cy="25" rx="6" ry="4" fill="#67ced5" />
        <g fill="#28745a">
          <path d="M19 73l4-8 4 8 M24 76l3-6 3 6 M70 27l3-6 3 6 M74 29l2-5 2 5" />
        </g>
        <path d="M36 89l3-5 3 5 M72 76l3-5 3 5" fill="#ffbd69" stroke="#86593b" strokeWidth=".45" />
        <path d="M30 93v5" stroke="#936650" strokeWidth="3" />
        {detailed &&
          stations.map((s) => (
            <line
              key={s.id}
              x1={x(s.x)}
              y1={z(s.z)}
              x2={labels[s.id][0]}
              y2={labels[s.id][1]}
              stroke="#103743"
              strokeWidth=".7"
            />
          ))}
        {stations.map((s) => (
          <circle
            key={s.id}
            cx={x(s.x)}
            cy={z(s.z)}
            r="3.3"
            fill={s.color}
            stroke="#0d3149"
            strokeWidth=".75"
          />
        ))}
        {telemetry.residents.map((r) => (
          <circle
            key={r.id}
            cx={x(r.x)}
            cy={z(r.z)}
            r="1.6"
            fill={r.hp === 0 ? '#66756c' : r.hp < 100 ? '#ff9580' : '#15384c'}
            stroke="white"
            strokeWidth=".48"
          >
            <title>
              {r.name} · {r.hp}/100
            </title>
          </circle>
        ))}
        <g
          transform={`translate(${x(telemetry.x)} ${z(telemetry.z)}) rotate(${(-telemetry.yaw * 180) / Math.PI})`}
        >
          <circle r="5.2" fill="#0b223bad" />
          <path d="M0 5L-3 -4L0 -2L3 -4Z" className="drift__map-car" />
        </g>
      </svg>
      {onTravel &&
        stations.map((s) => (
          <Button
            type="text"
            rootClassName="uiAction"
            key={s.id}
            className="drift__chart-pin"
            data-station={s.id}
            style={
              {
                left: labels[s.id][0] + '%',
                top: labels[s.id][1] + '%',
                '--station-color': s.color,
              } as React.CSSProperties
            }
            aria-label={`地图定位至${s.name.split(' / ')[0]}`}
            onClick={() => onTravel(s.id)}
          >
            {s.name.split(' / ')[0]}
          </Button>
        ))}
    </div>
  )
}
