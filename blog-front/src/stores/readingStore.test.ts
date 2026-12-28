import { afterEach, expect, it } from 'vitest'
import { useReadingStore } from './readingStore'

const article = { id: 'one', title: '第一篇', isFavorited: false }
const store = useReadingStore.getState
afterEach(() => store().clear())

it('keeps reading progress when revisiting or changing favorites', () => {
  store().remember('reader', article)
  store().updateProgress('one', 35)
  store().remember('reader', { ...article, id: 'two' })
  store().updateProgress('one', 70)
  store().remember('reader', { ...article, isFavorited: true })
  expect(store().entries[0]).toMatchObject({ progress: 35, isFavorited: true })
  expect(store().entries).toHaveLength(2)
})
it('does not save anonymous reading or transfer progress between accounts', () => {
  store().remember(null, article)
  expect(store().entries).toHaveLength(0)
  store().remember('reader', article)
  store().updateProgress('one', 65)
  store().remember('another', article)
  expect(store().entries[0].progress).toBeUndefined()
})
