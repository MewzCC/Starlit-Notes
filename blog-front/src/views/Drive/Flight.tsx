import { Button } from 'antd'
import type { CSSProperties } from 'react'
import {
  ArrowRightOutlined,
  CloudOutlined,
  GlobalOutlined,
  EnvironmentOutlined,
} from '@ant-design/icons'

type Props = {
  name: string
  bio?: string
  progress: number
  ready: boolean
  orbitVisible: boolean
  skipPending: boolean
  onSkip: () => void
}

export default function Flight({
  name,
  bio,
  progress,
  ready,
  orbitVisible,
  skipPending,
  onSkip,
}: Props) {
  const hero = progress < 0.24
  const phase =
    progress < 0.43
      ? { icon: GlobalOutlined, label: '近地轨道' }
      : progress < 0.68
        ? { icon: CloudOutlined, label: '穿越云层' }
        : { icon: EnvironmentOutlined, label: '星夜随笔' }
  const Icon = phase.icon
  const nameWidth = Array.from(name).reduce(
    (width, letter) => width + (/[a-z0-9]/i.test(letter) ? 0.59 : 1),
    0.35,
  )
  return (
    <section className="flight" aria-label="星球降落开场">
      <div
        className="flight__sky"
        aria-hidden="true"
        style={{ opacity: Math.max(0, 1 - progress * 3) }}
      >
        <i />
        <i />
      </div>
      {hero && (
        <div className="flight__intro" style={{ opacity: Math.min(1, (0.24 - progress) * 14) }}>
          <h1>
            Hi, I’m{' '}
            <em style={{ '--name-width': nameWidth } as CSSProperties}>
              {name}
              <span aria-hidden="true">.</span>
            </em>
          </h1>
          <p>{bio || '写代码，也记录生活。欢迎来我的小岛兜风。'}</p>
        </div>
      )}
      <div className="flight__route">
        <div
          className="flight__status"
          role="status"
          style={{ opacity: Math.max(0, Math.min(1, (0.82 - progress) * 10)) }}
        >
          <Icon />
          <span>{ready ? phase.label : orbitVisible ? '正在准备岛屿' : '正在加载场景'}</span>
        </div>
        <Button
          type="text"
          rootClassName="uiAction"
          className="flight__skip"
          aria-label={skipPending ? '正在登岛' : '跳过开场，直接登岛'}
          onClick={onSkip}
          disabled={skipPending}
        >
          {skipPending ? '正在登岛' : '直接登岛'} <ArrowRightOutlined />
        </Button>
      </div>
    </section>
  )
}
