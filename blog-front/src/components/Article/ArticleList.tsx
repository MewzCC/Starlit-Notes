import type { ReactNode } from 'react'
import { DownOutlined, ReloadOutlined } from '@ant-design/icons'
import type { useArticles } from './useArticles'
import ArticleCard from './ArticleCard'

type Results = ReturnType<typeof useArticles>

export function ArticleListStatus({ results, empty }: { results: Results; empty: ReactNode }) {
  const { pending, failed, retry, articles, total, next } = results
  if (pending)
    return (
      <div className="journalStatus" role="status">
        正在取回文章…
      </div>
    )
  if (failed)
    return (
      <div className="journalStatus" role="alert">
        <p>暂时没能加载文章。</p>
        <button className="journalAction" onClick={retry}>
          <ReloadOutlined />
          重新加载
        </button>
      </div>
    )
  if (!articles.length)
    return (
      <div className="journalStatus" role="status">
        {empty}
      </div>
    )
  if (articles.length < total)
    return (
      <div className="journalMore">
        <button className="journalChip" onClick={next}>
          加载更多 <DownOutlined />
        </button>
      </div>
    )
  return null
}

type Props = {
  results: Results
  onArticleClick: (id: string) => void
  empty?: ReactNode
}

export default function ArticleList({
  results,
  onArticleClick,
  empty = '这里还没有文章。',
}: Props) {
  return (
    <section aria-label="文章列表" aria-busy={results.pending}>
      {results.articles.map((article) => (
        <ArticleCard
          key={article.id}
          article={article}
          onClick={() => onArticleClick(article.id)}
        />
      ))}
      <ArticleListStatus results={results} empty={empty} />
    </section>
  )
}
