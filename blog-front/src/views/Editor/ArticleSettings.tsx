import { AutoComplete, Button, Input, Upload } from 'antd'
import { useEffect, useRef, useState } from 'react'
import { CheckOutlined, PictureOutlined, UploadOutlined, CloseOutlined } from '@ant-design/icons'
import { getAdminCategories, getAllCategories } from '../../api/meta'
import { message } from '../../components/Message/MessageProvider'
import type { CreateArticleRequest } from '../../types/api'
import { getImages } from '../../api/workspace'
import TagPicker from './TagPicker'
import { summaryOf, type Draft } from './drafts'

type Props = {
  canPublish: boolean
  draft: Draft
  update: (p: Partial<CreateArticleRequest>) => void
  onClose: () => void
}
const covers = [
  '/notes/coast-day.webp',
  '/notes/coast-night.webp',
  '/notes/0.webp',
  '/notes/1.webp',
  '/notes/2.webp',
  '/notes/3.webp',
  '/notes/4.webp',
  '/notes/5.webp',
]
export default function ArticleSettings({ draft, update, onClose, canPublish }: Props) {
  const [categories, setCategories] = useState<string[]>([])
  const [dragging, setDragging] = useState(false)
  const [images, setImages] = useState<string[]>([])
  const [coverOpen, setCoverOpen] = useState(false)
  const latest = useRef(update)
  useEffect(() => {
    latest.current = update
  }, [update])
  useEffect(() => {
    const list = canPublish
      ? getAdminCategories().catch(() => getAllCategories(true))
      : getAllCategories(true)
    void list
      .then(({ data }) => {
        if (data.code === 200) setCategories(data.data.map((c) => c.name))
      })
      .catch(() => {})
  }, [canPublish])
  const upload = (file?: File) => {
    if (!file) return
    if (
      !['image/jpeg', 'image/png', 'image/webp'].includes(file.type) ||
      file.size > 2 * 1024 * 1024
    ) {
      message.error('请选择不超过 2 MB 的 JPG、PNG 或 WebP 图片')
      return
    }
    const reader = new FileReader()
    reader.onerror = () => message.error('图片读取失败')
    reader.onload = () => {
      const image = new Image()
      image.onerror = () => message.error('无法打开这张图片')
      image.onload = () => {
        latest.current({ cover: image.src })
        setCoverOpen(false)
      }
      image.src = String(reader.result)
    }
    reader.readAsDataURL(file)
  }
  const summary = summaryOf(draft.content)
  return (
    <>
      <div className="writeSettingsHead">
        <h2>发布设置</h2>
        <Button
          type="text"
          rootClassName="uiAction"
          onClick={onClose}
          className="writeMobile"
          aria-label="关闭设置"
        >
          <CloseOutlined />
        </Button>
      </div>
      <div className="writeCoverLabel">
        <b>文章封面</b>
        {draft.cover && (
          <Button type="text" rootClassName="uiAction" onClick={() => update({ cover: '' })}>
            移除
          </Button>
        )}
      </div>
      <div
        className={'writeCover' + (dragging ? ' isDragging' : '')}
        onDragOver={(e) => {
          e.preventDefault()
          setDragging(true)
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault()
          setDragging(false)
          upload(e.dataTransfer.files[0])
        }}
      >
        {draft.cover ? <img src={draft.cover} alt="文章封面" /> : <div className="coverSample" />}
        <div>
          <Upload
            accept="image/jpeg,image/png,image/webp"
            showUploadList={false}
            beforeUpload={(file) => {
              upload(file)
              return Upload.LIST_IGNORE
            }}
          >
            <Button type="text" rootClassName="uiAction">
              <UploadOutlined />
              {draft.cover ? '更换' : '上传封面'}
            </Button>
          </Upload>
          <Button
            type="text"
            rootClassName="uiAction"
            aria-label="选择预设封面"
            aria-expanded={coverOpen}
            onClick={() => {
              setCoverOpen(!coverOpen)
              if (canPublish && !coverOpen)
                void getImages()
                  .then((items) => setImages(items.map((a) => a.url)))
                  .catch(() => message.error('图片库加载失败，仍可选择预设封面'))
            }}
          >
            <PictureOutlined />
            图库
          </Button>
        </div>
      </div>
      {coverOpen ? (
        <div className="writeCovers">
          {[...images, ...covers].map((src, i) => (
            <Button
              type="text"
              rootClassName="uiAction"
              key={src}
              aria-label={'封面 ' + (i + 1)}
              aria-pressed={src === draft.cover}
              onClick={() => {
                update({ cover: src })
                setCoverOpen(false)
              }}
            >
              <img alt="" src={src} loading="lazy" />
              {src === draft.cover && <CheckOutlined />}
            </Button>
          ))}
        </div>
      ) : (
        <small>可拖入图片，支持 JPG、PNG、WebP，最大 2 MB</small>
      )}
      <label htmlFor="writeCategory">分类</label>
      <AutoComplete
        id="writeCategory"
        value={draft.category}
        options={categories.map((value) => ({ value }))}
        placeholder="选择或输入分类"
        onChange={(category) => update({ category })}
        className="writeCategory"
        size="large"
      />
      <TagPicker canPublish={canPublish} tags={draft.tags} onChange={(tags) => update({ tags })} />
      <label htmlFor="writeSummary">
        摘要 <small>{draft.summary.length}/300</small>
      </label>
      <Input.TextArea
        variant="borderless"
        id="writeSummary"
        rows={4}
        value={draft.summary}
        onChange={(e) => update({ summary: e.target.value })}
        placeholder={summary || '留空时自动摘取正文前 140 字'}
        maxLength={300}
      />
    </>
  )
}
