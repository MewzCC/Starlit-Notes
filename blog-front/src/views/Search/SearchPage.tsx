import { Button, Form, Input } from 'antd'
import { useEffect, useMemo, useState } from 'react'
import { RadarChartOutlined, SearchOutlined } from '@ant-design/icons'
import { useJournalState } from '../Drive/journalState'
import { getAllTags } from '../../api/meta'
import ArticleList from '../../components/Article/ArticleList'
import { useArticles } from '../../components/Article/useArticles'
import IslandHeader from '../../components/Layout/IslandHeader'
import type { ArticleSummary } from '../../types/api'
import './search-page.css'

export type SearchPageProps = {
  query: string
  onSearch?: (query: string) => void
  onArticleClick: (id: string) => void
}

const sorts = { relevance: '综合排序', latest: '最新发布', popular: '最多阅读' }

function SearchResults({ query, onArticleClick, onSearch }: SearchPageProps) {
  const [term, setTerm] = useState(query)
  const [topics, setTopics] = useState<string[]>([])
  const island = !!onSearch
  useEffect(() => {
    let active = true
    if (island)
      void getAllTags(true)
        .then(({ data }) => {
          if (active && data.code === 200) setTopics(data.data.slice(0, 6).map((t) => t.name))
        })
        .catch(() => {})
    return () => {
      active = false
    }
  }, [island])
  const [sort, setSort] = useJournalState<keyof typeof sorts>('sort', 'relevance')
  const results = useArticles({ keyword: query }, 100)
  const articles = useMemo(() => {
    const newest = (a: ArticleSummary, b: ArticleSummary) =>
      Date.parse(b.publishDate) - Date.parse(a.publishDate)
    const keyword = query.toLocaleLowerCase()
    const relevance = (article: ArticleSummary) =>
      article.title.toLocaleLowerCase().includes(keyword)
        ? 2
        : article.summary?.toLocaleLowerCase().includes(keyword)
          ? 1
          : 0
    return results.articles.slice().sort((a, b) => {
      if (sort === 'popular') return b.views - a.views || newest(a, b)
      if (sort === 'latest') return newest(a, b)
      return relevance(b) - relevance(a) || newest(a, b)
    })
  }, [results.articles, query, sort])
  return (
    <main className="journalMain searchRoot">
      <IslandHeader
        station="search"
        label="SEARCH · 站内搜索"
        title={island ? '瞭望台搜索' : query ? '“' + query + '”' : '搜索文章'}
      >
        {!results.pending && !results.failed && (
          <p role="status">
            {query && island ? '“' + query + '” · ' : ''}找到 {results.total} 篇文章
          </p>
        )}
      </IslandHeader>
      {onSearch && (
        <Form
          className="bookSearch"
          onFinish={() => {
            onSearch(term.trim())
          }}
        >
          <RadarChartOutlined aria-hidden="true" className="searchRadar" />
          <Input
            variant="borderless"
            aria-label="手记关键词"
            type="search"
            value={term}
            placeholder="输入标题、标签或关键词"
            onChange={(e) => setTerm(e.target.value)}
          />
          <Button type="text" rootClassName="uiAction" className="journalAction" htmlType="submit">
            <SearchOutlined aria-hidden="true" />
            搜索
          </Button>
          {topics.length > 0 && (
            <div className="searchTopics">
              {topics.map((t) => (
                <Button
                  type="text"
                  rootClassName="uiAction"
                  key={t}
                  onClick={() => {
                    setTerm(t)
                    onSearch(t)
                  }}
                >
                  #{t}
                </Button>
              ))}
            </div>
          )}
        </Form>
      )}
      <div role="group" aria-label="排序方式" className="journalTools">
        {(Object.keys(sorts) as (keyof typeof sorts)[]).map((key) => (
          <Button
            type="text"
            rootClassName="uiAction"
            key={key}
            className="journalChip"
            aria-pressed={key === sort}
            onClick={() => setSort(key)}
          >
            {sorts[key]}
          </Button>
        ))}
      </div>
      <ArticleList
        results={{ ...results, articles }}
        onArticleClick={onArticleClick}
        empty={
          <>
            <h2>没找到相关文章</h2>试试更短的关键词，或者去分类里看看。
          </>
        }
      />
    </main>
  )
}

export default function SearchPage(props: SearchPageProps) {
  return <SearchResults key={props.query} {...props} />
}
