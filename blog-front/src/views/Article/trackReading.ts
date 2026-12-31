import { readingAPI, readingSession, type ArticleState, type Location } from '../../api/reading'
import { useReadingStore, type ReadingEntry } from '../../stores/readingStore'
import { useOpenNote } from '../../components/Assistant/answers'
import { readingLayout } from './readingAnchor'
import {
  attachReader,
  pendingSave,
  pendingPosition,
  pendingWriteId,
  discardPending,
  reconcile,
  syncPosition,
} from './readingSync'

export type ReaderStatus = {
  state?: ArticleState
  problem?: 'conflict' | 'load' | 'save' | 'retrying'
  hint?: 'restored' | 'nearby' | 'offer'
}

export function trackReading(
  layout: ReturnType<typeof readingLayout>,
  bar: HTMLElement,
  owner: string | null,
  entry: ReadingEntry,
  backward: boolean,
  report: (status: ReaderStatus) => void,
  initial?: Promise<ArticleState | null>,
) {
  const { id } = entry
  const detach = attachReader(id)
  const session = readingSession()
  const events = new AbortController()
  const opts = { signal: events.signal, passive: true }
  const active = () => !events.signal.aborted && !session.aborted
  let state: ArticleState | undefined
  let problem: ReaderStatus['problem']
  let hint: ReaderStatus['hint']
  const update = () => {
    if (active()) report({ state, problem, hint })
  }
  let request = 0
  let interactive = false,
    moved = false,
    qualified = false,
    done = false,
    blocked = false
  let current: Location | undefined, saved: Location | undefined
  let visibleSince = 0,
    endSince = 0,
    dirtySince = 0,
    changedAt = 0,
    adjustUntil = 0
  let readingDay = ''
  let awaitInput = false
  let lastY = layout.viewport.scrollTop
  let inputUntil = 0
  const temp = () => useReadingStore.getState().entries.find((e) => e.id === id)
  const selected = useReadingStore.getState().resume === id
  let skipRestore =
    useReadingStore.getState().markTarget?.articleId === id ||
    backward ||
    useOpenNote.getState().citation?.id === id
  function explicitTarget() {
    flush()
    moved = false
    current = undefined
    skipRestore = true
    adjustUntil = 0
    inputUntil = 0
    hint = undefined
    update()
  }
  const stopCitation = useOpenNote.subscribe((s) => {
    if (s.citation?.id === id) explicitTarget()
  })
  function restore(loc: Location) {
    skipRestore = false
    saved = loc
    hint = layout.restore(loc) ? 'nearby' : 'restored'
    lastY = layout.viewport.scrollTop
    adjustUntil = Date.now() + 3000
    inputUntil = 0
    update()
  }
  function cancelAuto(event?: Event) {
    interactive = true
    adjustUntil = 0
    // Clicking a control can resize the sticky bar or move focus. Neither
    // should turn a programmatic scroll into a new reading position.
    if (
      event?.target instanceof Element &&
      event.target.closest('[data-site-dialog],button,input,textarea,.ant-select')
    ) {
      inputUntil = 0
      return
    }
    inputUntil = Date.now() + 1200
  }
  function reset() {
    current = undefined
    moved = qualified = done = false
    visibleSince = endSince = dirtySince = 0
    readingDay = ''
  }
  function record(loc: Location) {
    current = loc
    changedAt = Date.now()
    dirtySince ||= changedAt
  }
  async function send(snapshot?: Location & { visitOnly: boolean }) {
    if (!state || !active()) return
    const epoch = state.epoch
    try {
      const progress = await syncPosition(id, state, snapshot)
      if (!active() || state.epoch !== epoch) return
      state = { ...state, progress }
      problem = undefined
      update()
    } catch (error) {
      if (!active()) return
      problem = 'save'
      update()
      if ((error as { status?: number }).status === 409) void refresh()
    }
  }
  function flush(leaving = false) {
    if (
      !owner ||
      !state ||
      state.mode === 'paused' ||
      !qualified ||
      !active() ||
      (blocked && !leaving) ||
      problem === 'conflict' ||
      !current
    )
      return
    const loc = current
    const visitOnly = !moved && !!(state.mode === 'unset' ? temp() : state.progress)
    current = undefined
    dirtySince = 0
    if (state.mode === 'unset') {
      const prev = temp()
      useReadingStore.getState().remember(owner, {
        ...entry,
        anchor: visitOnly ? prev?.anchor : loc.anchor,
        progress: visitOnly ? prev?.progress : loc.percent,
      })
    } else void send({ ...loc, visitOnly })
  }
  function measure(scroll = false) {
    const now = Date.now()
    const { visible, atEnd, fraction } = layout.measure()
    bar.style.transform = 'scaleX(' + fraction + ')'
    const y = layout.viewport.scrollTop
    const userScroll = scroll && y !== lastY && now < inputUntil
    lastY = y
    if (
      !owner ||
      !active() ||
      document.hidden ||
      !visible ||
      document.querySelector('[data-site-dialog]')
    ) {
      visibleSince = endSince = 0
      if (qualified) flush()
      return
    }
    visibleSince ||= now
    if (atEnd) endSince ||= now
    else endSince = 0
    if (userScroll && problem !== 'conflict') {
      awaitInput = false
      moved = true
      interactive = true
      inputUntil = now + 350
      done = false
      if (state && state.mode !== 'paused') record(layout.capture(false))
    }
  }
  function tick() {
    if (
      !active() ||
      document.hidden ||
      !state ||
      awaitInput ||
      blocked ||
      state.mode === 'paused' ||
      problem === 'conflict'
    )
      return
    measure()
    if (!visibleSince) return
    const now = Date.now()
    const day = new Date(now + 8 * 3600000).toISOString().slice(0, 10)
    const finished = !!endSince && now - endSince >= 2000
    if (now - visibleSince >= 5000 && readingDay !== day) {
      qualified = true
      readingDay = day
      done = finished
      record(layout.capture(done))
      flush()
    } else if (qualified && finished && !done) {
      done = true
      record(layout.capture(true))
      flush()
    } else if (dirtySince && (now - changedAt >= 1000 || now - dirtySince >= 10000)) flush()
  }

  async function refresh() {
    if (!owner || !active()) return
    const seq = ++request
    blocked = true
    try {
      await pendingSave(id)?.catch(() => {})
      if (!active()) return
      const next = seq === 1 && initial ? await initial : await readingAPI.state(id)
      if (!next) throw new Error('reading state unavailable')
      if (!active() || seq !== request) return
      const first = !state
      const changed = state && state.epoch !== next.epoch
      const remote =
        state &&
        !changed &&
        state.progress?.revision !== next.progress?.revision &&
        pendingPosition(id)?.visitOnly !== true &&
        next.progress?.lastWriteId !== pendingWriteId(id)
      state = next
      if (next.mode !== 'unset') useReadingStore.getState().remove()
      if (changed) {
        reset()
        awaitInput = true
        saved = undefined
        hint = undefined
        adjustUntil = 0
      }
      const action = reconcile(id, next)
      problem =
        action === 'conflict' || (problem === 'conflict' && !changed) ? 'conflict' : undefined
      blocked = false
      const t = temp()
      const retryPosition = action === 'retry' ? pendingPosition(id) : undefined
      const loc =
        retryPosition && !retryPosition.visitOnly
          ? retryPosition
          : next.mode === 'unset' && t
            ? { percent: t.progress ?? 0, anchor: t.anchor ?? null }
            : next.progress
      if (first && selected) useReadingStore.setState({ resume: null })
      if (
        !problem &&
        first &&
        loc &&
        loc.percent < 100 &&
        (loc.percent > 0 || loc.anchor) &&
        (next.mode !== 'paused' || selected) &&
        !skipRestore
      ) {
        saved = loc
        if (interactive) hint = 'offer'
        else restore(loc)
      } else if (remote && next.mode === 'enabled' && !action && next.progress) {
        problem = 'conflict'
      }
      if (action === 'retry') {
        problem = 'retrying'
        void send()
      }
      measure()
    } catch {
      if (!active() || seq !== request) return
      problem = state ? 'save' : 'load'
      blocked = false
    }
    update()
  }

  function onResize() {
    layout.updateHeader()
    if (saved && Date.now() < adjustUntil && !skipRestore) {
      layout.restore(saved)
      lastY = layout.viewport.scrollTop
    }
    measure()
  }
  const observer = new ResizeObserver(onResize)
  observer.observe(layout.viewport)
  if (layout.author) observer.observe(layout.author)
  const interval = owner ? window.setInterval(tick, 250) : undefined
  const target = layout.target
  target.addEventListener('scroll', () => measure(true), opts)
  for (const event of ['wheel', 'touchstart', 'touchmove', 'pointerdown'])
    target.addEventListener(event, cancelAuto, opts)
  window.addEventListener(
    'keydown',
    (e) => {
      if (['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', ' '].includes(e.key))
        cancelAuto(e)
    },
    opts,
  )
  window.addEventListener('resize', onResize, opts)
  window.addEventListener('online', refresh, opts)
  document.addEventListener(
    'visibilitychange',
    () => {
      if (document.hidden) {
        flush(true)
        visibleSince = endSince = 0
      } else void refresh()
    },
    opts,
  )
  window.addEventListener('pagehide', () => flush(true), opts)
  measure()
  void refresh()
  return {
    observe: (content: HTMLElement) => {
      observer.observe(content)
      if (content.previousElementSibling) observer.observe(content.previousElementSibling)
    },
    refresh,
    explicitTarget,
    async change(action: 'enable' | 'later') {
      if (!state || !active()) return
      if (action === 'enable') {
        const settings = await readingAPI.change(state.epoch, 'enabled')
        if (!active()) return
        state = { ...state, ...settings }
        reset()
        discardPending()
        useReadingStore.getState().clear()
        hint = undefined
        measure()
      } else {
        const result = await readingAPI.later(id, !state.later)
        if (!active()) return
        state = { ...state, ...result }
      }
      update()
    },
    resolve(local: boolean) {
      if (!state) return
      const pending = pendingPosition(id)
      const loc = pending && !pending.visitOnly ? pending : layout.capture(done)
      discardPending(id)
      problem = undefined
      reset()
      if (local) void send({ ...loc, visitOnly: false })
      else if (state.progress) restore(state.progress)
      update()
    },
    jump() {
      if (hint === 'offer' && saved) {
        current = undefined
        moved = false
        restore(saved)
      } else {
        cancelAuto()
        adjustUntil = 0
        hint = undefined
        layout.viewport.scrollTop = 0
        moved = true
        awaitInput = false
        record({ percent: 0, anchor: null })
        update()
      }
    },
    close() {
      flush(true)
      detach()
      events.abort()
      observer.disconnect()
      stopCitation()
      window.clearInterval(interval)
    },
  }
}
