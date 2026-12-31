import { Button } from 'antd'
import type { ReactNode } from 'react'
import { DownOutlined, ReloadOutlined } from '@ant-design/icons'
import type { useArticles } from './useArticles'
import PinnedArticle from './PinnedArticle'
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
        <Button type="text" className="journalAction" onClick={retry}>
          <ReloadOutlined />
          重新加载
        </Button>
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
        <Button type="text" className="journalChip" onClick={next}>
          加载更多 <DownOutlined />
        </Button>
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
  const pinned = results.articles[0]?.pinned ? results.articles[0] : undefined
  return (
    <section aria-label="文章列表" aria-busy={results.pending}>
      {pinned && <PinnedArticle article={pinned} onOpen={onArticleClick} />}
      {(pinned ? results.articles.slice(1) : results.articles).map((article) => (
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
