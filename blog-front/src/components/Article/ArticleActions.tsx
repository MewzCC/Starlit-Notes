import { Button } from 'antd'
import { useState } from 'react'
import { LikeOutlined, LikeFilled, StarOutlined, StarFilled, LinkOutlined } from '@ant-design/icons'
import type { ArticleDetail } from '../../types/api'
import './article-actions.css'

interface ArticleActionsProps {
  article: ArticleDetail
  onLike: () => Promise<unknown>
  onFavorite: () => Promise<unknown>
  onShare: () => Promise<unknown>
}

export default function ArticleActions({
  article,
  onLike,
  onFavorite,
  onShare,
}: ArticleActionsProps) {
  const [busy, setBusy] = useState(false)
  const run = async (action: () => Promise<unknown>) => {
    if (busy) return
    setBusy(true)
    try {
      await action()
    } catch {
      /* Request errors are shown by the interceptor. */
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="articleActions">
      <Button
        type="text"
        rootClassName="uiAction"
        className="journalChip"
        aria-label="点赞"
        aria-pressed={article.isLiked}
        onClick={() => run(onLike)}
        disabled={busy}
      >
        {article.isLiked ? <LikeFilled /> : <LikeOutlined />} {article.likes}
      </Button>
      <Button
        type="text"
        rootClassName="uiAction"
        className="journalChip"
        aria-label="收藏"
        aria-pressed={article.isFavorited}
        onClick={() => run(onFavorite)}
        disabled={busy}
      >
        {article.isFavorited ? <StarFilled /> : <StarOutlined />} {article.favorites}
      </Button>
      <Button
        type="text"
        rootClassName="uiAction"
        className="journalChip"
        onClick={() => run(onShare)}
        disabled={busy}
      >
        <LinkOutlined /> 复制链接
      </Button>
    </div>
  )
}
