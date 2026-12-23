import { useRef } from 'react'
import { useJournalState } from '../Drive/journalState'
import { useSettingsStore } from '../../stores/settingsStore'
import { FireOutlined, DownOutlined, ArrowRightOutlined, EyeOutlined } from '@ant-design/icons'
import { ArticleListStatus } from '../../components/Article/ArticleList'
import { useArticles } from '../../components/Article/useArticles'
import IslandHeader from '../../components/Layout/IslandHeader'
import type { ArticleSummary } from '../../types/api'
import './archive-page.css'

export type ArchivePageProps = {
  onArticleClick: (id: string) => void
}

export default function ArchivePage({ onArticleClick }: ArchivePageProps) {
  const island = useSettingsStore((s) => s.presentation === 'island')
  const [folded, setFolded] = useJournalState<number[]>('foldedYears', [])
  const sections = useRef(new Map<number, HTMLElement>())
  const results = useArticles({}, 100)
  const years = new Map<number, ArticleSummary[]>()
  for (const article of results.articles
    .slice()
    .sort((a, b) => Date.parse(b.publishDate) - Date.parse(a.publishDate))) {
    const year = new Date(article.publishDate).getFullYear()
    if (!years.has(year)) years.set(year, [])
    years.get(year)?.push(article)
  }
  return (
    <main className="journalMain archiveRoot">
      <IslandHeader
        station="archive"
        label="CAMPFIRE ARCHIVE"
        title={island ? '篝火时光轴' : '文章归档'}
      >
        {!results.pending && !results.failed && <p>从最近的一篇读起，共 {results.total} 篇。</p>}
      </IslandHeader>
      {island && years.size > 0 && (
        <nav className="campTrail" aria-label="跳到年份">
          <FireOutlined />
          {Array.from(years.keys(), (year) => (
            <button
              key={year}
              onClick={() => {
                setFolded((list) => list.filter((y) => y !== year))
                requestAnimationFrame(() =>
                  sections.current.get(year)?.scrollIntoView({
                    block: 'start',
                    behavior: matchMedia('(prefers-reduced-motion: reduce)').matches
                      ? 'instant'
                      : 'smooth',
                  }),
                )
              }}
            >
              {year}
            </button>
          ))}
        </nav>
      )}
      {Array.from(years, ([year, articles]) => (
        <section
          key={year}
          ref={(el) => {
            if (el) sections.current.set(year, el)
            else sections.current.delete(year)
          }}
          className="archiveShelf"
          aria-label={year + ' 年'}
        >
          <h2>
            {island ? (
              <button
                className="campYear"
                aria-expanded={!folded.includes(year)}
                onClick={() =>
                  setFolded((list) =>
                    list.includes(year) ? list.filter((y) => y !== year) : [...list, year],
                  )
                }
              >
                {year} <small>{articles.length} 篇</small>
                <DownOutlined aria-hidden="true" />
              </button>
            ) : (
              year
            )}
          </h2>
          <div hidden={island && folded.includes(year)}>
            {articles.map((article) => (
              <button
                key={article.id}
                className="archiveItem"
                onClick={() => onArticleClick(article.id)}
              >
                <time dateTime={article.publishDate}>
                  {new Date(article.publishDate).toLocaleDateString('zh-CN', {
                    month: '2-digit',
                    day: '2-digit',
                  })}
                </time>
                <strong>{article.title}</strong>
                <span>
                  <EyeOutlined />
                  {article.views}
                </span>
                <ArrowRightOutlined aria-hidden="true" />
              </button>
            ))}
          </div>
        </section>
      ))}
      <ArticleListStatus results={results} empty="书架上还没有文章。" />
    </main>
  )
}
