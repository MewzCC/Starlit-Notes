import { Button } from 'antd'
import type { Category, Tag } from '../../types/api'
import { AppstoreOutlined, EnvironmentOutlined, TagsOutlined } from '@ant-design/icons'

type Props = {
  options: (Category | Tag)[]
  tag: boolean
  currentId: string
  onChoose: (id: string, name: string) => void
}

const routes = [
  'M7 61 C11 35 23 21 35 44 S52 79 65 43 S82 18 95 56',
  'M5 29 C14 44 22 61 35 55 S57 29 65 55 S90 82 95 43',
]

function Chart() {
  return (
    <svg className="topicChart" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
      <path
        fill="var(--chart-land)"
        stroke="var(--chart-coast)"
        strokeWidth=".55"
        d="M-6 8 Q2 10 5 7 T18 12 Q26 18 29 10 T44 15 L49 23 Q50 30 44 31 C32 28 29 53 23 52 S20 65 17 69 Q13 72 12 80 T1 98 L-6 96Z"
      />
      <path
        fill="var(--chart-land)"
        stroke="var(--chart-coast)"
        strokeWidth=".55"
        d="M108 26 Q93 16 90 35 C79 35 79 42 76 50 S72 60 65 57 Q52 55 55 68 C61 81 45 85 46 92 L40 106 H106Z"
      />
      <path
        d="M-6 15 Q1 19 6 13 T14 17 Q24 25 28 17 T43 20 Q47 25 40 27 C30 25 23 48 20 48 L10 65 Q6 66 4 83 L-5 88 M110 32 Q95 29 92 44 C79 44 84 57 73 63 S59 57 60 68 Q68 83 54 88 L48 106"
        fill="none"
        stroke="var(--chart-coast)"
        strokeWidth=".35"
      />
      {routes.map((d, i) => (
        <path
          key={d}
          d={d}
          fill="none"
          strokeDasharray="4 6"
          strokeWidth="1.5"
          vectorEffect="non-scaling-stroke"
          stroke="currentColor"
          opacity={i === 0 ? 0.8 : 0.35}
        />
      ))}
    </svg>
  )
}

export default function TopicChooser({ options, tag, currentId, onChoose }: Props) {
  const choices = [
    { id: 'all', name: '全部', count: options.reduce((total, v) => total + v.count, 0) },
    ...options,
  ]
  const selected = choices.find((opt) => opt.id === currentId || opt.name === currentId)
  return (
    <div
      role="group"
      aria-label={tag ? '文章标签' : '文章分类'}
      className={tag ? 'tagStall' : 'topicAtlas'}
    >
      {!tag && <Chart />}
      <div className="topicLegend">
        {tag ? (
          <>
            <TagsOutlined />
            港口集市 · {options.length} 个话题
          </>
        ) : (
          <>
            <AppstoreOutlined />
            风车地图 · {options.length} 条路线
          </>
        )}
      </div>
      <div className="topicChoices">
        {choices.map((option, i) => {
          const current = option === selected || (!currentId && !i)
          return (
            <Button
              type="text"
              rootClassName="uiAction"
              key={option.id}
              aria-pressed={current}
              className={tag ? 'marketTag' : 'atlasPin'}
              aria-label={option.name}
              onClick={() => {
                if (!current) onChoose(option.id, option.name)
              }}
            >
              {!tag && <EnvironmentOutlined aria-hidden="true" />}
              <span>
                {tag && i > 0 ? '# ' : ''}
                {option.name}
              </span>
              {i > 0 && <small>{option.count}</small>}
            </Button>
          )
        })}
      </div>
    </div>
  )
}
