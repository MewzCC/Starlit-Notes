import { Button } from 'antd'
import { useEffect, useRef, useState, useContext } from 'react'
import { JournalContext } from '../Drive/journalState'
import { getAllCategories, getAllTags } from '../../api/meta'
import ArticleList from '../../components/Article/ArticleList'
import { useArticles } from '../../components/Article/useArticles'
import IslandHeader from '../../components/Layout/IslandHeader'
import type { Category, Tag } from '../../types/api'
import type { Route } from '../../types/route'
import { useSettingsStore } from '../../stores/settingsStore'
import TopicChooser from './TopicChooser'
import './category-page.css'

export type CategoryPageProps = {
  id: string
  name: string
  tag?: boolean
  onNavigate: (route: Route) => void
  onArticleClick: (id: string) => void
}

function CategoryResults({
  id,
  tag,
  name,
  onArticleClick,
  optionsReady,
}: Omit<CategoryPageProps, 'onNavigate'> & { optionsReady: boolean }) {
  const results = useArticles(
    !id || id === 'all' ? {} : tag ? { tag: name || id } : { category: id },
  )
  const journal = useContext(JournalContext)
  const count = useRef<HTMLDivElement>(null)
  const revealed = useRef(false)
  useEffect(() => {
    if (
      !journal ||
      journal.backward ||
      !id ||
      id === 'all' ||
      !optionsReady ||
      results.pending ||
      revealed.current
    )
      return
    const target = count.current
    const reader = target?.closest('.islandBook__scroll')
    if (!target || !reader) return
    revealed.current = true
    if (target.getBoundingClientRect().top > reader.getBoundingClientRect().bottom - 145) {
      target.scrollIntoView({
        behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
        block: 'start',
      })
    }
  }, [id, journal, optionsReady, results.pending])
  return (
    <>
      {!results.pending && !results.failed && (
        <div ref={count} className="journalSub categoryTotal" role="status">
          {name && id !== 'all' ? name + ' · ' : ''}共 {results.total} 篇文章
        </div>
      )}
      <ArticleList results={results} onArticleClick={onArticleClick} />
    </>
  )
}

export default function CategoryPage({
  id,
  name,
  tag = false,
  onNavigate,
  onArticleClick,
}: CategoryPageProps) {
  const island = useSettingsStore((s) => s.presentation === 'island')
  const [options, setOptions] = useState<(Category | Tag)[]>([])
  const [error, setError] = useState(false)
  const [retry, setRetry] = useState(0)
  useEffect(() => {
    let active = true
    const fetchOptions = tag ? getAllTags : getAllCategories
    fetchOptions(true)
      .then(({ data }) => {
        if (!active) return
        if (data.code === 200) setOptions(data.data)
        setError(data.code !== 200)
      })
      .catch(() => {
        if (active) setError(true)
      })
    return () => {
      active = false
    }
  }, [tag, retry])

  const all = !id || id === 'all'
  const heading = tag ? '文章标签' : '文章分类'
  const choose = (id: string, name: string) =>
    onNavigate({ name: tag ? 'tag' : 'category', params: { id, name } })
  return (
    <main className="journalMain categoryRoot">
      <IslandHeader
        station={tag ? 'tag' : 'category'}
        label={tag ? 'HARBOR MARKET' : 'WINDMILL'}
        title={island ? (tag ? '港口标签集市' : '分类航线图') : all ? heading : name || id}
      >
        <p>
          {island
            ? tag
              ? '挑一枚吊牌，看看同一话题下的文章。'
              : '点选航线，沿着感兴趣的方向读下去。'
            : tag
              ? '按话题筛选文章。'
              : '开发笔记、创作实验和生活随笔。'}
        </p>
      </IslandHeader>
      {island ? (
        <TopicChooser
          options={options}
          tag={tag}
          currentId={all ? 'all' : tag ? name || id : id}
          onChoose={choose}
        />
      ) : (
        <div role="group" className="journalTools" aria-label={heading}>
          <Button
            type="text"
            rootClassName="uiAction"
            className="journalChip"
            aria-pressed={all}
            onClick={() => {
              if (!all) choose('all', heading)
            }}
          >
            全部
          </Button>
          {options.map((option) => {
            const current = !all && (tag ? (name || id) === option.name : id === option.id)
            return (
              <Button
                type="text"
                rootClassName="uiAction"
                key={option.id}
                className="journalChip"
                aria-pressed={current}
                onClick={() => {
                  if (!current) choose(option.id, option.name)
                }}
              >
                {tag && '#'}
                {option.name}
                <small>{option.count}</small>
              </Button>
            )
          })}
        </div>
      )}
      {error && (
        <Button
          type="text"
          rootClassName="uiAction"
          className="journalChip"
          onClick={() => setRetry((n) => n + 1)}
        >
          重新加载{tag ? '标签' : '分类'}
        </Button>
      )}
      <CategoryResults
        optionsReady={!!options.length || error}
        key={id + '-' + name}
        id={id}
        name={name}
        tag={tag}
        onArticleClick={onArticleClick}
      />
    </main>
  )
}
