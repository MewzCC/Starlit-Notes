import { Button } from 'antd'
import { ArrowRightOutlined, ReadOutlined } from '@ant-design/icons'
import { useArticles } from '../../components/Article/useArticles'
import type { ArticleDetail, ArticleSummary } from '../../types/api'
import type { Route } from '../../types/route'
import { chapters, isExperiment, stationCard } from '../Drive/chapters'
import StationArt from '../Drive/StationArt'

type Props = { article: ArticleDetail; onNavigate: (route: Route) => void }

export default function JournalResources({ article, onNavigate }: Props) {
  const { articles } = useArticles({}, 20)
  const relevance = (other: ArticleSummary) => {
    const common = other.tags.filter((tag) => article.tags.includes(tag))
    return 2 * common.length + Number(!!article.category && article.category === other.category)
  }
  const related = articles
    .filter((a) => a.id !== article.id && relevance(a) > 0)
    .sort((a, b) => relevance(b) - relevance(a))
    .slice(0, 2)
  const stop = isExperiment(article)
    ? 'work'
    : article.tags.includes('旅行')
      ? 'archive'
      : 'category'
  const heading = {
    work: '车库里的立体模型',
    archive: '营地里的旅行时光',
    category: '沿着航线发现更多',
  }[stop]
  return (
    <section aria-label="相关阅读" className="journalResources">
      <h2>
        <ReadOutlined aria-hidden="true" /> 继续翻阅
      </h2>
      {related.map((other) => (
        <Button
          type="text"
          rootClassName="uiAction"
          key={other.id}
          className="journalRelated"
          onClick={() => onNavigate({ name: 'article', params: { id: other.id } })}
        >
          <span>{other.title}</span>
          <ArrowRightOutlined aria-hidden="true" />
        </Button>
      ))}
      <Button
        type="text"
        rootClassName="uiAction"
        className="journalDetour"
        onClick={() => onNavigate(chapters[stop])}
      >
        <StationArt id={stop} />
        <span>
          <strong>{heading}</strong>
          {stationCard[stop].action}
        </span>
        <ArrowRightOutlined aria-hidden="true" />
      </Button>
    </section>
  )
}
