import { Button, Input, Select, Upload } from 'antd'
import { useState } from 'react'
import { CopyOutlined, DeleteOutlined, SearchOutlined, UploadOutlined } from '@ant-design/icons'
import { deleteImage, getImages, uploadImage, type Asset } from '../../../api/workspace'
import { DeskDialog, LoadingState } from './WorkspaceUI'
import { errorText, useResource } from './useResource'
import { previewSources, recoverImage } from '../../../utils/media'

const presets = [
  '海岸日光',
  '海岸夜色',
  '穿过云层',
  '海边灯塔',
  '环岛公路',
  '夜海',
  '镜头手记',
  '小岛来信',
].map((name, i) => ({
  id: 'preset' + i,
  url: '/notes/' + (['coast-day', 'coast-night'][i] ?? i - 2) + '.webp',
  name,
  uses: 0,
  createdAt: '',
  size: 0,
  width: 0,
  height: 0,
}))
const info = (a: Asset) =>
  a.createdAt
    ? a.width +
      ' × ' +
      a.height +
      ' · ' +
      (a.size > 1048576 ? (a.size / 1048576).toFixed(1) + ' MB' : Math.ceil(a.size / 1024) + ' KB')
    : '内置封面'
export default function ImageManager() {
  const { data, error, refresh } = useResource(getImages)
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState('all')
  const [busy, setBusy] = useState(false)
  const [drag, setDrag] = useState(false)
  const [notice, setNotice] = useState('')
  const [selected, setSelected] = useState<Asset>()
  const [confirm, setConfirm] = useState(false)
  const picker = {
    multiple: true,
    disabled: busy,
    showUploadList: false,
    accept: 'image/jpeg,image/png,image/webp',
    beforeUpload: (file: File, files: File[]) => {
      if (file === files[0]) void upload(files)
      return Upload.LIST_IGNORE
    },
  }
  const items = [...(data ?? []), ...presets].filter(
    (a) =>
      a.name.toLowerCase().includes(query.trim().toLowerCase()) &&
      (filter === 'all' ||
        (filter === 'preset'
          ? !a.createdAt
          : a.createdAt && (filter === 'uploads' || (filter === 'used' ? a.uses : !a.uses)))),
  )
  async function upload(files: File[]) {
    if (busy || !files.length) return
    setBusy(true)
    let count = 0
    const failed: string[] = []
    for (const f of files) {
      try {
        if (!['image/png', 'image/jpeg', 'image/webp'].includes(f.type) || f.size > 8 * 1024 * 1024)
          throw new Error('仅支持 8 MB 内的 JPG、PNG、WebP')
        await uploadImage(f)
        count++
      } catch (e) {
        failed.push(f.name + ' · ' + errorText(e))
      }
    }
    if (count) {
      setFilter('all')
      setQuery('')
      refresh()
    }
    setNotice(
      '已上传 ' +
        count +
        ' 张图片' +
        (failed.length ? '，失败 ' + failed.length + ' 张。' + failed[0] : ''),
    )
    setBusy(false)
  }
  const close = () => {
    if (!busy) {
      setSelected(undefined)
      setConfirm(false)
      setNotice('')
    }
  }
  async function remove(a: Asset) {
    setBusy(true)
    try {
      await deleteImage(a.id)
      setSelected(undefined)
      setConfirm(false)
      refresh()
      setNotice('图片已删除')
    } catch (e) {
      setNotice(errorText(e))
    } finally {
      setBusy(false)
    }
  }
  async function copy(a: Asset) {
    const url = new URL(a.url, location.href).href
    try {
      await navigator.clipboard.writeText(url)
      setNotice('链接已复制')
    } catch {
      setNotice('请手动复制链接：' + url)
    }
  }
  return (
    <div className="desk">
      <header className="deskHeading">
        <div>
          <h2>图片管理</h2>
          <p>
            已上传 {data?.length ?? '—'} 张 · {presets.length} 张内置封面
          </p>
        </div>
        <Upload {...picker}>
          <Button type="text" rootClassName="uiAction" className="deskPrimary" disabled={busy}>
            <UploadOutlined />
            {busy ? '处理中…' : '上传图片'}
          </Button>
        </Upload>
      </header>

      <div className="deskTools">
        <label>
          <SearchOutlined />
          <Input
            variant="borderless"
            type="search"
            placeholder="搜索图片名称"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
        <Select
          className="uiSelect"
          aria-label="图片筛选"
          value={filter}
          onChange={(value: string) => setFilter(value)}
          options={[
            { value: 'all', label: '全部图片' },
            { value: 'uploads', label: '我的上传' },
            { value: 'used', label: '正在使用' },
            { value: 'idle', label: '未引用' },
            { value: 'preset', label: '内置封面' },
          ]}
        />
      </div>
      <Upload {...picker} className="deskDropPicker">
        <Button
          type="text"
          rootClassName="uiAction"
          className="deskDrop"
          data-drag={drag}
          disabled={busy}
          onDragOver={(e) => {
            e.preventDefault()
            setDrag(true)
          }}
          onDragLeave={() => setDrag(false)}
          onDrop={(e) => {
            e.preventDefault()
            setDrag(false)
            void upload(Array.from(e.dataTransfer.files))
          }}
        >
          拖入或选择图片，支持批量上传 · JPG、PNG、WebP，每张不超过 8 MB
        </Button>
      </Upload>
      {!selected && notice && <p role="status">{notice}</p>}
      {error || !data ? (
        <LoadingState error={error} retry={refresh} />
      ) : items.length ? (
        <div className="deskImages">
          {items.map((a) => (
            <article className="deskPanel" key={a.id}>
              <Button
                type="text"
                rootClassName="uiAction"
                className="assetPreview"
                onClick={() => {
                  setNotice('')
                  setSelected(a)
                }}
              >
                <img
                  {...previewSources(a.url)}
                  loading="lazy"
                  alt=""
                  onError={(e) => recoverImage(e.currentTarget, a.url)}
                />
                <strong>{a.name}</strong>
              </Button>
              <footer>
                <small>{info(a)}</small>
                <Button
                  type="text"
                  rootClassName="uiAction"
                  aria-label={'复制链接 ' + a.name}
                  onClick={() => copy(a)}
                >
                  <CopyOutlined />
                </Button>
                {a.createdAt && (
                  <Button
                    type="text"
                    rootClassName="uiAction"
                    title={a.uses ? '文章使用中' : '删除图片'}
                    aria-label={'删除 ' + a.name}
                    disabled={!!a.uses || busy}
                    onClick={() => {
                      setNotice('')
                      setSelected(a)
                      setConfirm(true)
                    }}
                  >
                    <DeleteOutlined />
                  </Button>
                )}
              </footer>
            </article>
          ))}
        </div>
      ) : (
        <div className="deskEmpty">没有符合条件的图片</div>
      )}
      {selected && (
        <DeskDialog title={confirm ? '删除图片' : selected.name} close={close}>
          <img className="assetFull" src={selected.url} alt={selected.name} />
          <p>
            {confirm
              ? '确定永久删除「' + selected.name + '」？请先确认本地草稿和站外页面没有使用它。'
              : info(selected) +
                (selected.createdAt
                  ? ' · ' + selected.uses + ' 篇文章引用 · ' + selected.createdAt.slice(0, 10)
                  : '')}
          </p>
          {notice && <p role="status">{notice}</p>}
          <footer>
            <Button type="text" rootClassName="uiAction" disabled={busy} onClick={close}>
              {confirm ? '取消' : '关闭'}
            </Button>
            <Button
              type="text"
              rootClassName="uiAction"
              className="deskPrimary"
              disabled={busy}
              onClick={() => (confirm ? remove(selected) : copy(selected))}
            >
              {confirm ? '确认删除' : '复制链接'}
            </Button>
          </footer>
        </DeskDialog>
      )}
    </div>
  )
}
