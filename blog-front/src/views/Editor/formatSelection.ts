import type { MarkdownFormat } from './MarkdownToolbar'

export function formatSelection(type: MarkdownFormat, text: string, start: number, end: number) {
  const selected = text.slice(start, end)
  const prefix = { h1: '# ', h2: '## ', h3: '### ', quote: '> ', ul: '- ', ol: '1. ' }
  let insert = '',
    mark = ''
  if (type in prefix) {
    const sample =
      type === 'quote' ? '引用内容' : type === 'ul' || type === 'ol' ? '列表项' : '标题'
    mark = selected ? '' : sample
    insert = (selected || sample)
      .split('\n')
      .map((s, i) => (type === 'ol' ? i + 1 + '. ' : prefix[type as keyof typeof prefix]) + s)
      .join('\n')
  } else if (type === 'link' || type === 'image') {
    mark = 'https://'
    insert =
      (type === 'image' ? '!' : '') +
      '[' +
      (selected || (type === 'image' ? '图片描述' : '链接文字')) +
      '](' +
      mark +
      ')'
  } else if (type === 'rule') insert = '\n---\n'
  else if (type === 'table') {
    mark = '列一'
    insert = '| 列一 | 列二 |\n| --- | --- |\n| ' + (selected || '内容') + ' | 内容 |\n'
  } else {
    const fence =
      type === 'bold' ? '**' : type === 'italic' ? '*' : selected.includes('\n') ? '```' : '`'
    const sample = type === 'bold' ? '加粗文字' : type === 'italic' ? '斜体文字' : '代码'
    mark = selected ? '' : sample
    const gap = fence === '```' ? '\n' : ''
    insert = fence + gap + (selected || sample) + gap + fence
  }
  if (
    (type in prefix || type === 'table' || insert.startsWith('```')) &&
    start > 0 &&
    text[start - 1] !== '\n'
  )
    insert = '\n' + insert
  const cursor = start + (mark ? insert.lastIndexOf(mark) : insert.length)
  return {
    content: text.slice(0, start) + insert + text.slice(end),
    start: cursor,
    end: cursor + mark.length,
  }
}
