import { Button } from 'antd'
import { lazy, Suspense, useState } from 'react'
import {
  AimOutlined,
  CameraOutlined,
  CarOutlined,
  CompassOutlined,
  SwapOutlined,
  TeamOutlined,
} from '@ant-design/icons'
import type { ResidentTelemetry } from './island'
import './field-guide.css'

const Exhibit = lazy(() => import('./Exhibit'))
const notes: Record<string, string> = {
  shio: '小汐把颜料装进背包，沿着环岛路收集海水在不同时间的颜色。',
  kai: '望远镜从不离身。阿屿总在日落前抵达灯塔，为归港的船点灯。',
  momo: '帽檐上有一封小小的信。每天早上，MOMO 从广场出发派送明信片。',
  bolt: '天黑以后，BOLT 会点亮安全帽上的小灯，检查码头的每一根缆绳。',
  miso: '米酥最喜欢北岸晒暖的石头。找不到它时，听听小铃铛的声音。',
  foxy: '总爱在书店附近探头张望。白尾巴一晃，橘子又钻进了灌木丛。',
  capy: '顶着一颗橘子慢慢散步。路过西边的荷塘时，别忘了和它打个招呼。',
  bunny: '棉花把睡袋卷好绑在背包上，每天都在找新的露营地。',
  puddle: '戴着水手帽的泡泡刚学会认路，偶尔会把斑马线当成小码头。',
  van: '橘红车身，奶油白车顶。冲浪板、旅行箱和一卷野餐垫都已经绑好。',
}

type Props = {
  residents: ResidentTelemetry[]
  onVisit: (id: string) => void
  onPhoto: (id: string) => void
}

export default function FieldGuide({ residents, onVisit, onPhoto }: Props) {
  const [selected, select] = useState('shio')
  const [van, showVan] = useState(false)
  const ordered = [...residents].sort(
    (a, b) => Number(['kai', 'shio'].includes(b.id)) - Number(['kai', 'shio'].includes(a.id)),
  )
  const resident = ordered.find((r) => r.id === selected) ?? ordered[0]
  if (!resident) return <p role="status">岛民正在出门散步…</p>
  const current = van ? 'van' : resident.id
  const name = van ? '海风号' : resident.name
  const kind = van ? '环岛旅行车' : resident.kind
  return (
    <div className="fieldGuide">
      <div className="fieldGuide__scene">
        <span className="fieldGuide__number">
          {van
            ? 'VAN'
            : String(ordered.indexOf(resident) + 1).padStart(2, '0') +
              ' / ' +
              ordered.length.toString().padStart(2, '0')}
        </span>
        <Button
          type="text"
          rootClassName="uiAction"
          className="fieldGuide__swap"
          aria-pressed={van}
          onClick={() => showVan(!van)}
        >
          {van ? (
            <>
              <TeamOutlined /> 看岛民
            </>
          ) : (
            <>
              <CarOutlined /> 看座驾
            </>
          )}
        </Button>
        <Suspense fallback={<img src={`/assets/island/people/${current}.webp`} alt={name} />}>
          <Exhibit character id={current} label={name} />
        </Suspense>
        <Button
          type="text"
          rootClassName="uiAction"
          className="fieldGuide__photo"
          aria-label={'跟拍' + name}
          onClick={() => onPhoto(current)}
        >
          <CameraOutlined /> 跟拍
        </Button>
        <span className="fieldGuide__tip">
          <SwapOutlined /> 拖动旋转
        </span>
      </div>
      <section className="fieldGuide__caption" aria-live="polite">
        <h3>
          {name}
          <small>{kind}</small>
        </h3>
        {!van && (
          <span className="fieldGuide__health">
            {resident.recovering ? '正在休息，稍后回来' : `${resident.hp} / 100 HP`}
          </span>
        )}
        <p>{notes[current]}</p>
        {!van && (
          <Button
            type="text"
            rootClassName="uiAction"
            className="fieldGuide__start"
            onClick={() => onVisit(resident.id)}
          >
            <CompassOutlined /> 去见{resident.name}
          </Button>
        )}
      </section>
      <div className="fieldGuide__list">
        {ordered.map((r) => (
          <div className="fieldGuide__entry" data-active={r.id === resident.id && !van} key={r.id}>
            <Button
              type="text"
              rootClassName="uiAction"
              className="fieldGuide__pick"
              aria-label={'查看' + r.name + '模型'}
              aria-pressed={r.id === resident.id && !van}
              onClick={() => {
                select(r.id)
                showVan(false)
              }}
            >
              <img src={`/assets/island/people/${r.id}.webp`} alt="" width={52} height={52} />
              <span>
                <strong>{r.name}</strong>
                <small>{r.recovering ? '休息中' : r.hp + ' HP'}</small>
              </span>
            </Button>
            <Button
              type="text"
              rootClassName="uiAction"
              className="fieldGuide__visit"
              aria-label={'寻找' + r.name}
              title={'开车去见' + r.name}
              onClick={() => onVisit(r.id)}
            >
              <AimOutlined />
            </Button>
          </div>
        ))}
      </div>
      <p className="fieldGuide__note">
        点头像看模型，点「跟拍」陪岛民走一段，点准星开车去找他们。体力耗尽后休息 12 秒就会恢复。
      </p>
    </div>
  )
}
