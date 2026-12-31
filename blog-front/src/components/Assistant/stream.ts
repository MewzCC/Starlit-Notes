import type { Reference } from '../../api/knowledge'
// The Go endpoint sends one JSON object per SSE data line. Keep both
// incomplete UTF-8 characters and incomplete lines across network reads.
export async function readChatStream(
  stream: ReadableStream<Uint8Array>,
  signal: AbortSignal,
  onText: (text: string) => void,
  onReferences?: (refs: Reference[]) => void,
) {
  const reader = stream.getReader()
  const decoder = new TextDecoder()
  let pending = ''
  let text = ''
  const stop = () => {
    void reader.cancel().catch(() => {})
  }
  signal.addEventListener('abort', stop)
  try {
    while (!signal.aborted) {
      const { done, value } = await reader.read()
      if (signal.aborted) break
      pending += decoder.decode(value, { stream: !done })
      const lines = pending.split('\n')
      pending = done ? '' : lines.pop()!
      for (const line of lines) {
        if (!line.startsWith('data:')) continue
        const payload = line.slice(5).trim()
        if (payload === '[DONE]' && text.trim()) return text
        const event = JSON.parse(payload)
        if (Array.isArray(event.references)) {
          onReferences?.(event.references)
          continue
        }
        if (event.error || typeof event.text !== 'string') throw new Error('回答中断')
        text += event.text
        onText(text)
      }
      if (done) break
    }
    throw new Error('回答中断')
  } finally {
    signal.removeEventListener('abort', stop)
    stop()
    reader.releaseLock()
  }
}
