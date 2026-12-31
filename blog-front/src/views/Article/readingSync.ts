import {
  readingAPI,
  readingSession,
  type ArticleState,
  type Location,
  type ProgressWrite,
  type Position,
} from '../../api/reading'

type Snapshot = Location & { visitOnly: boolean }
type Pending = {
  write: ProgressWrite
  next?: Snapshot
  running?: Promise<Position>
  checking?: Promise<void>
  session: AbortSignal
}
const pending = new Map<string, Pending>()
const attached = new Set<string>()

// A reader may close the article before the network comes back.
export function attachReader(id: string) {
  attached.add(id)
  return () => attached.delete(id)
}
// Include the state comparison in the barrier used by lists and newly opened readers.
export function retryDetached() {
  for (const [id, item] of pending) {
    if (attached.has(id) || item.checking || item.running) continue
    item.checking = (async () => {
      try {
        const state = await readingAPI.state(id)
        if (!attached.has(id) && pending.get(id) === item && reconcile(id, state) === 'retry')
          await syncPosition(id, state)
      } catch (error) {
        if ((error as { status?: number }).status === 404 && pending.get(id) === item)
          pending.delete(id)
      } finally {
        item.checking = undefined
      }
    })()
  }
}
window.addEventListener('online', retryDetached)
export const unsyncedIds = () => Array.from(pending.keys())
let bound: AbortSignal | undefined
export function discardPending(id?: string) {
  if (id) pending.delete(id)
  else pending.clear()
}
export function pendingPosition(id: string) {
  const item = pending.get(id)
  return item?.next ?? item?.write
}
export function pendingSave(id: string) {
  const item = pending.get(id)
  return item?.checking ?? item?.running
}
export function reconcile(id: string, state: ArticleState) {
  const item = pending.get(id)
  if (!item || item.running) return
  if (item.session.aborted || state.mode !== 'enabled' || state.epoch !== item.write.epoch) {
    pending.delete(id)
    return
  }
  if (state.progress?.lastWriteId === item.write.writeId) {
    if (!item.next) {
      pending.delete(id)
      return
    }
    item.write = write(state, item.next)
    item.next = undefined
  }
  if (item.write.baseRevision !== (state.progress?.revision ?? 0)) {
    // A passive visit carries no local position to resolve against the other device.
    if (item.write.visitOnly && !item.next) {
      pending.delete(id)
      return
    }
    return 'conflict'
  }
  return 'retry'
}

function write(state: ArticleState, snapshot: Snapshot): ProgressWrite {
  return {
    ...snapshot,
    writeId: crypto.randomUUID(),
    epoch: state.epoch,
    baseRevision: state.progress?.revision ?? 0,
  }
}

async function drain(id: string, item: Pending) {
  for (;;) {
    const result = await readingAPI.save(id, item.write)
    if (item.session.aborted || pending.get(id) !== item) throw new Error('reading reset')
    if (!item.next) {
      pending.delete(id)
      return result
    }
    item.write = {
      ...item.next,
      writeId: crypto.randomUUID(),
      epoch: item.write.epoch,
      baseRevision: result.revision,
    }
    item.next = undefined
  }
}

// Keep the same write ID after an uncertain response. Only coalesce unsent positions.
export function syncPosition(id: string, state: ArticleState, snapshot?: Snapshot) {
  let item = pending.get(id)
  if (!item) {
    if (!snapshot) throw new Error('missing position')
    const session = readingSession()
    item = { write: write(state, snapshot), session }
    pending.set(id, item)
    if (bound !== session) {
      bound = session
      session.addEventListener('abort', () => pending.clear(), { once: true })
    }
  } else if (snapshot && !snapshot.visitOnly) item.next = snapshot
  if (!item.running) {
    const current = item
    item.running = drain(id, item).finally(() => {
      current.running = undefined
    })
  }
  return item.running
}

export const waitForSaves = () =>
  Promise.allSettled(Array.from(pending.values(), (v) => v.checking ?? v.running))

export const pendingWriteId = (id: string) => pending.get(id)?.write.writeId
