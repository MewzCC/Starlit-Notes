import { Button } from 'antd'
import { ArrowRightOutlined, EyeOutlined, LikeOutlined, MessageOutlined } from '@ant-design/icons'
import type { ArticleSummary } from '../../types/api'
import { previewSources, recoverImage } from '../../utils/media'
import './article-card.css'

export type ArticleCardProps = {
  article: ArticleSummary
  onClick: () => void
}

export default function ArticleCard({ article, onClick }: ArticleCardProps) {
  const { title, cover, category, summary, publishDate, tags } = article
  return (
    <article className="journalStory" aria-label={title}>
      <div className="journalStamp">
        <time dateTime={publishDate}>
          {new Date(publishDate).toLocaleDateString('zh-CN', {
            year: 'numeric',
            month: '2-digit',
            day: '2-digit',
          })}
        </time>
        {category && <span>{category}</span>}
      </div>
      {cover && (
        <img
          key={cover}
          {...previewSources(cover)}
          onError={(e) => recoverImage(e.currentTarget, cover, article.id)}
          alt=""
          loading="lazy"
        />
      )}
      <div className="journalCopy">
        <h2>
          <Button type="text" rootClassName="uiAction" onClick={onClick}>
            {title}
          </Button>
        </h2>
        {summary && <p>{summary}</p>}
        <div className="journalStats">
          <span aria-label={'阅读 ' + article.views}>
            <EyeOutlined />
            {article.views}
          </span>
          <span aria-label={'点赞 ' + article.likes}>
            <LikeOutlined />
            {article.likes}
          </span>
          <span aria-label={'评论 ' + article.comments}>
            <MessageOutlined />
            {article.comments}
          </span>
          {tags.map((tag) => (
            <span className="journalTag" key={tag}>
              #{tag}
            </span>
          ))}
        </div>
      </div>
      <ArrowRightOutlined aria-hidden="true" className="journalGo" />
    </article>
  )
}
