import { expect, it, vi } from 'vitest'
import { readChatStream } from './stream'

function packetStream(source: string) {
  const bytes = new TextEncoder().encode(source)
  return new ReadableStream<Uint8Array>({
    start(controller) {
      for (const byte of bytes) controller.enqueue(Uint8Array.of(byte))
      controller.close()
    },
  })
}
it('renders each SSE update even when reads split Chinese characters or delimiters', async () => {
  const seen: string[] = []
  const body = packetStream(
    ': ping\r\ndata: {"text":"星"}\r\n\r\ndata: {"text":"夜🌙"}\n\ndata: [DONE]\n\n',
  )
  const text = await readChatStream(body, new AbortController().signal, (t) => seen.push(t))
  expect(seen).toEqual(['星', '星夜🌙'])
  expect(text).toBe('星夜🌙')
})
it('treats an incomplete response as interrupted', async () => {
  const seen = vi.fn()
  await expect(
    readChatStream(
      packetStream('data: {"text":"只收到一半"}\n\n'),
      new AbortController().signal,
      seen,
    ),
  ).rejects.toThrow('回答中断')
  expect(seen).toHaveBeenCalledWith('只收到一半')
})
it('cancels an outstanding stream read when stopped', async () => {
  const cancel = vi.fn()
  const control = new AbortController()
  const pending = readChatStream(new ReadableStream({ cancel }), control.signal, vi.fn())
  control.abort()
  await expect(pending).rejects.toThrow()
  expect(cancel).toHaveBeenCalled()
})
