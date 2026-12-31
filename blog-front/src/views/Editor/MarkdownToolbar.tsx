import { Button } from 'antd'
import {
  BoldOutlined,
  ItalicOutlined,
  OrderedListOutlined,
  UnorderedListOutlined,
  LinkOutlined,
  PictureOutlined,
  CodeOutlined,
  LineOutlined,
  TableOutlined,
} from '@ant-design/icons'
import './markdown-toolbar.css'

const tools = [
  ['h1', '一级标题', 'H1'],
  ['h2', '二级标题', 'H2'],
  ['h3', '三级标题', 'H3'],
  ['bold', '加粗 · Ctrl+B', <BoldOutlined />],
  ['italic', '斜体 · Ctrl+I', <ItalicOutlined />],
  ['quote', '引用', <b className="quoteMark">“</b>],
  ['ul', '无序列表', <UnorderedListOutlined />],
  ['ol', '有序列表', <OrderedListOutlined />],
  ['link', '链接 · Ctrl+K', <LinkOutlined />],
  ['image', '图片链接', <PictureOutlined />],
  ['code', '代码', <CodeOutlined />],
  ['table', '表格', <TableOutlined />],
  ['rule', '分隔线', <LineOutlined />],
] as const
export type MarkdownFormat = (typeof tools)[number][0]

export default function MarkdownToolbar({
  onFormat,
}: {
  onFormat: (type: MarkdownFormat) => void
}) {
  return (
    <div className="writeTools" role="group" aria-label="Markdown 格式">
      {tools.map(([type, tip, icon]) => (
        <Button
          type="text"
          rootClassName="uiAction"
          key={type}
          aria-label={tip.split(' ·')[0]}
          title={tip}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => onFormat(type)}
        >
          {icon}
        </Button>
      ))}
    </div>
  )
}
