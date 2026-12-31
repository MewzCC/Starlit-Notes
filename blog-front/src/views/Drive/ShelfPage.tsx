import { Button } from 'antd'
import { useJournalState } from './journalState'
import { LeftOutlined, RightOutlined } from '@ant-design/icons'
import { useArticles } from '../../components/Article/useArticles'
import ArticleList, { ArticleListStatus } from '../../components/Article/ArticleList'
import ArticleCard from '../../components/Article/ArticleCard'
import IslandHeader from '../../components/Layout/IslandHeader'
import type { Route } from '../../types/route'
import { isExperiment } from './chapters'
import { travelStops } from './island'
import { lazy, Suspense } from 'react'
import StationArt from './StationArt'
const Exhibit = lazy(() => import('./Exhibit'))

function Models() {
  const [index, setIndex] = useJournalState('exhibit', 0)
  const stop = travelStops[index]
  const move = (d: number) => setIndex((i) => (i + d + travelStops.length) % travelStops.length)
  return (
    <section className="modelPlates" aria-label="地标模型图鉴">
      <Button type="text" rootClassName="uiAction" aria-label="上一个模型" onClick={() => move(-1)}>
        <LeftOutlined />
      </Button>
      <figure>
        <Suspense fallback={<StationArt id={stop.id} />}>
          <Exhibit id={stop.id} label={stop.name.split(' / ')[0]} />
        </Suspense>
        <figcaption aria-live="polite">
          <small>
            BLENDER · 0{index + 1} / 0{travelStops.length}
          </small>
          <strong>{stop.name.split(' / ')[0]}</strong>
          <span>{stop.en}</span>
          <span className="dragTip">左右拖动旋转</span>
        </figcaption>
      </figure>
      <Button type="text" rootClassName="uiAction" aria-label="下一个模型" onClick={() => move(1)}>
        <RightOutlined />
      </Button>
    </section>
  )
}

export default function ShelfPage({
  work,
  onNavigate,
}: {
  work: boolean
  onNavigate: (route: Route) => void
}) {
  const results = useArticles({ feed: !work || undefined }, 20)
  const open = (id: string) => onNavigate({ name: 'article', params: { id } })
  const experiments = results.articles.filter(isExperiment)
  return (
    <main className="journalMain shelfRoot">
      <IslandHeader
        station={work ? 'work' : 'notes'}
        label={work ? 'MAKER GARAGE · 车库' : 'LITTLE BOOKSHOP · 书店'}
        title={work ? '创作实验' : '岛上书架'}
      >
        <p>
          {work
            ? '翻看地标模型，了解小岛背后的设计和代码。'
            : '这里收着我的开发笔记、创作实验和一些生活片段。'}
        </p>
      </IslandHeader>
      {work ? (
        <>
          <Models />
          <section aria-label="创作笔记">
            {experiments.map((a) => (
              <ArticleCard key={a.id} article={a} onClick={() => open(a.id)} />
            ))}
            {!experiments.length &&
              !!results.articles.length &&
              !results.pending &&
              !results.failed && <p className="journalSub">已加载的文章中还没有相关笔记。</p>}
            <ArticleListStatus results={results} empty="暂时没有创作笔记。" />
          </section>
        </>
      ) : (
        <ArticleList results={results} onArticleClick={open} />
      )}
    </main>
  )
}
