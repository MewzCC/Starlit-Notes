import { Button, Input, type InputRef } from 'antd'
import { useCallback, useEffect, useRef, useState } from 'react'
import { CloseOutlined, EnterOutlined } from '@ant-design/icons'
import { isAxiosError } from 'axios'
import { adminMetadata, getAllTags } from '../../api/meta'
import { message } from '../../components/Message/MessageProvider'
import { uniqueTags } from './drafts'

type Props = {
  canPublish: boolean
  tags: string[]
  onChange: (tags: string[]) => void
}

export default function TagPicker({ canPublish, tags, onChange }: Props) {
  const [options, setOptions] = useState<string[]>([])
  const [text, setText] = useState('')
  const [expanded, setExpanded] = useState(false)
  const input = useRef<InputRef>(null)
  const composing = useRef(false)
  const registering = useRef(new Set<string>())
  const version = useRef(0)
  const refresh = useCallback(async () => {
    const current = ++version.current
    try {
      const { data } = await (canPublish
        ? adminMetadata.tags.list().catch(() => getAllTags(true))
        : getAllTags(true))
      if (data.code === 200 && current === version.current) setOptions(data.data.map((t) => t.name))
    } catch {
      // Offline drafts can still use custom tags.
    }
  }, [canPublish])
  useEffect(() => {
    void refresh()
    window.addEventListener('focus', refresh)
    return () => window.removeEventListener('focus', refresh)
  }, [refresh])

  const selected = uniqueTags(tags)
  const used = new Set(selected.map((name) => name.toLowerCase()))
  const known = new Map(options.map((name) => [name.toLowerCase(), name]))
  const query = text.trim().toLowerCase()
  const matches = options.filter(
    (name) => !used.has(name.toLowerCase()) && name.toLowerCase().includes(query),
  )

  async function register(name: string) {
    const key = name.toLowerCase()
    if (registering.current.has(key)) return
    registering.current.add(key)
    try {
      const { data } = await adminMetadata.tags.create(name)
      if (data.code === 409) return void refresh()
      if (data.code !== 200) throw new Error(data.message)
      setOptions((prev) => uniqueTags([...prev, data.data.name]))
    } catch (error) {
      if (isAxiosError(error) && error.response?.status === 409) void refresh()
      else message.warning('标签已保留在草稿中，发布时将重新同步')
    } finally {
      registering.current.delete(key)
    }
  }

  function commit(value: string, create: boolean) {
    const names = uniqueTags(value.split(/[,，\r\n]/))
    if (names.some((name) => name.length > 255)) {
      message.warning('单个标签最多 255 个字符')
      return
    }
    const added = names
      .filter((name) => !used.has(name.toLowerCase()))
      .map((name) => known.get(name.toLowerCase()) ?? name)
    if (added.length) onChange([...selected, ...added])
    if (canPublish && create) {
      for (const name of names) if (!known.has(name.toLowerCase())) void register(name)
    }
    setText('')
    if (create) input.current?.focus()
  }

  return (
    <div
      className="writeTagPicker"
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget) && text && !composing.current)
          commit(text, false)
      }}
    >
      <div className="writeTagTitle">
        <label htmlFor="writeTags">标签</label>
        {matches.length > 5 && !query && (
          <Button
            type="text"
            rootClassName="uiAction"
            aria-expanded={expanded}
            onClick={() => setExpanded(!expanded)}
          >
            {expanded ? '收起' : '全部 ' + matches.length + ' 个'}
          </Button>
        )}
      </div>
      <div className="writeTagBox">
        {selected.map((name) => (
          <Button
            type="text"
            rootClassName="uiAction"
            className="writeTagChip"
            key={name}
            aria-label={'移除标签 ' + name}
            onClick={() => onChange(selected.filter((t) => t !== name))}
          >
            <span># {name}</span>
            <CloseOutlined aria-hidden />
          </Button>
        ))}
        <div className="writeTagEntry">
          <Input
            variant="borderless"
            ref={input}
            id="writeTags"
            value={text}
            placeholder="输入标签，按 Enter 添加"
            autoComplete="off"
            enterKeyHint="done"
            onCompositionStart={() => {
              composing.current = true
            }}
            onCompositionEnd={() => {
              composing.current = false
            }}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (composing.current || e.nativeEvent.isComposing || e.keyCode === 229) return
              if (e.key === 'Enter') {
                e.preventDefault()
                commit(text, true)
              } else if (e.key === 'Backspace' && !text && selected.length && !e.repeat) {
                e.preventDefault()
                onChange(selected.slice(0, -1))
              }
            }}
          />
          {query && (
            <Button
              type="text"
              rootClassName="uiAction"
              aria-label="添加标签"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => commit(text, true)}
            >
              <EnterOutlined />
            </Button>
          )}
        </div>
      </div>
      {!!matches.length && (
        <div className="writeSuggestions">
          {(expanded || query ? matches : matches.slice(0, 5)).map((name) => (
            <Button
              type="text"
              rootClassName="uiAction"
              key={name}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => commit(name, true)}
            >
              # {name}
            </Button>
          ))}
        </div>
      )}
    </div>
  )
}
