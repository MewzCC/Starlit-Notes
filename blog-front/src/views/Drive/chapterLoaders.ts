// Shared with React.lazy. Warming a module does not mount the chapter, start
// data requests, or create the garage's WebGL context.
export const chapterLoaders = {
  plaza: () => import('./PlazaPage'),
  shelf: () => import('./ShelfPage'),
  topics: () => import('../Category/CategoryPage'),
  archive: () => import('../Archive/ArchivePage'),
  guestbook: () => import('../Guestbook/GuestbookPage'),
  about: () => import('../About/AboutPage'),
  search: () => import('../Search/SearchPage'),
}

export function prepareChapters(enableGuestbook: boolean) {
  const connection = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection
  if (connection?.saveData || !window.requestIdleCallback) return
  const idle = window.requestIdleCallback(
    () => {
      const modules = Object.entries(chapterLoaders).filter(
        ([key]) => enableGuestbook || key !== 'guestbook',
      )
      void Promise.allSettled(modules.map(([, load]) => load()))
    },
    { timeout: 800 },
  )
  return () => window.cancelIdleCallback(idle)
}
