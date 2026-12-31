import { Button, Typography } from 'antd'
import { useRef, useState } from 'react'
import { useJournalState } from '../Drive/journalState'
import { useSettingsStore } from '../../stores/settingsStore'
import { FireOutlined, DownOutlined, ArrowRightOutlined, EyeOutlined } from '@ant-design/icons'
import { ArticleListStatus } from '../../components/Article/ArticleList'
import { useArticles } from '../../components/Article/useArticles'
import IslandHeader from '../../components/Layout/IslandHeader'
import type { ArticleSummary } from '../../types/api'
import { noteCover } from '../../utils/noteCover'
import './archive-page.css'

export type ArchivePageProps = {
  onArticleClick: (id: string) => void
}

export default function ArchivePage({ onArticleClick }: ArchivePageProps) {
  const island = useSettingsStore((s) => s.presentation === 'island')
  const [folded, setFolded] = useJournalState<number[]>('foldedYears', [])
  const sections = useRef(new Map<number, HTMLElement>())
  const results = useArticles({}, 100)
  const [preview, setPreview] = useState<ArticleSummary>()

  const years = new Map<number, ArticleSummary[]>()
  for (const article of results.articles
    .slice()
    .sort((a, b) => Date.parse(b.publishDate) - Date.parse(a.publishDate))) {
    const year = new Date(article.publishDate).getFullYear()
    if (!years.has(year)) years.set(year, [])
    years.get(year)?.push(article)
  }
  const visible = (a: ArticleSummary) => !folded.includes(new Date(a.publishDate).getFullYear())
  const selected = preview && visible(preview) ? preview : results.articles.find(visible)
  const timeline = Array.from(years, ([year, articles]) => (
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
        <Button
          type="text"
          rootClassName="uiAction"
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
        </Button>
      </h2>
      <div hidden={folded.includes(year)}>
        {articles.map((article) => (
          <Button
            type="text"
            rootClassName="uiAction"
            key={article.id}
            className="archiveItem"
            data-preview={!island && selected?.id === article.id}
            onFocus={island ? undefined : () => setPreview(article)}
            onMouseEnter={island ? undefined : () => setPreview(article)}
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
          </Button>
        ))}
      </div>
    </section>
  ))
  return (
    <main className="journalMain archiveRoot">
      <IslandHeader
        station="archive"
        label="CAMPFIRE ARCHIVE"
        title={island ? '篝火时光轴' : '文章归档'}
      >
        {!results.pending && !results.failed && (
          <p>
            {island ? '从最近的一篇读起，' : ''}共 {results.total} 篇文章
            {document.querySelector('link[type="application/rss+xml"]') && (
              <Typography.Link
                className="archiveFeed"
                href="/rss.xml"
                target="_blank"
                rel="noopener"
              >
                RSS 订阅
              </Typography.Link>
            )}
          </p>
        )}
      </IslandHeader>
      {island && years.size > 0 && (
        <nav className="campTrail" aria-label="跳到年份">
          <FireOutlined />
          {Array.from(years.keys(), (year) => (
            <Button
              type="text"
              rootClassName="uiAction"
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
            </Button>
          ))}
        </nav>
      )}
      {island ? (
        timeline
      ) : (
        <div className="archiveIndex">
          <div>{timeline}</div>
          {selected && (
            <aside className="archivePreview">
              <Button
                type="text"
                rootClassName="uiAction"
                key={selected.id}
                onClick={() => onArticleClick(selected.id)}
              >
                <img src={selected.cover || noteCover(selected.id)} alt="" />
                <small>
                  {selected.category} · {selected.publishDate.slice(0, 10)}
                </small>
                <strong>{selected.title}</strong>
                <p>{selected.summary}</p>
                <span>
                  阅读文章 <ArrowRightOutlined />
                </span>
              </Button>
            </aside>
          )}
        </div>
      )}
      <ArticleListStatus results={results} empty="书架上还没有文章。" />
    </main>
  )
}
