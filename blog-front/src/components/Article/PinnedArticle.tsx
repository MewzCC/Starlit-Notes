import { Button } from 'antd'
import { ArrowRightOutlined, PushpinFilled } from '@ant-design/icons'
import type { ArticleSummary } from '../../types/api'
import { noteCover } from '../../utils/noteCover'
import { previewSources, recoverImage } from '../../utils/media'
import './pinned-article.css'

type Props = { article: ArticleSummary; onOpen: (id: string) => void }

export default function PinnedArticle({ article, onOpen }: Props) {
  const cover = article.cover || noteCover(article.id)
  return (
    <Button
      type="text"
      className="pinnedArticle"
      aria-label={'置顶文章，阅读' + article.title}
      onClick={() => onOpen(article.id)}
    >
      <span className="pinCopy">
        <span className="pinLabel">
          <PushpinFilled /> 置顶文章
        </span>
        <strong>{article.title}</strong>
        {article.summary && <span className="pinSummary">{article.summary}</span>}
        <span className="pinLink">
          阅读全文 <ArrowRightOutlined />
        </span>
      </span>
      <img
        key={cover}
        {...previewSources(cover)}
        sizes="(max-width: 600px) 96vw, 40vw"
        alt=""
        onError={(e) => recoverImage(e.currentTarget, cover, article.id)}
      />
    </Button>
  )
}
