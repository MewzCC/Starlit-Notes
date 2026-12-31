import type { Route } from '../types/route'

export const routeToUrl = (route: Route): string => {
  const params = new URLSearchParams()
  params.set('page', route.name)
  if ('params' in route && route.params) {
    Object.entries(route.params).forEach(([key, value]) => {
      params.set(key, String(value))
    })
  }
  return `?${params.toString()}`
}

export const urlToRoute = (query = window.location.search): Route => {
  const params = new URLSearchParams(query)
  const page = params.get('page')

  switch (page) {
    case 'notifications':
    case 'plaza':
    case 'library':
    case 'experiments':
      return { name: page }
    case 'article':
      return { name: 'article', params: { id: params.get('id') || '' } }
    case 'category':
      return {
        name: 'category',
        params: { id: params.get('id') || '', name: params.get('name') || '' },
      }
    case 'tag':
      return { name: 'tag', params: { id: params.get('id') || '', name: params.get('name') || '' } }
    case 'search':
      return { name: 'search', params: { query: params.get('query') || '' } }
    case 'archive':
      return { name: 'archive' }
    case 'guestbook':
      return { name: 'guestbook' }
    case 'about':
      return { name: 'about' }
    case 'editor':
      return params.get('id')
        ? { name: 'editor', params: { id: params.get('id')! } }
        : { name: 'editor' }
    case 'user': {
      const tab = params.get('tab')
      return {
        name: 'user',
        params: {
          tab: tab === 'history' || tab === 'favorites' || tab === 'settings' ? tab : 'profile',
        },
      }
    }
    case 'admin': {
      const tab = params.get('tab')
      return tab === 'dashboard' ||
        tab === 'holidays' ||
        tab === 'users' ||
        tab === 'seo' ||
        tab === 'articles' ||
        tab === 'images' ||
        tab === 'logs' ||
        tab === 'ai' ||
        tab === 'knowledge' ||
        tab === 'tags' ||
        tab === 'categories' ||
        tab === 'review' ||
        tab === 'settings'
        ? { name: 'admin', params: { tab } }
        : { name: 'admin' }
    }
    case 'auth':
      return { name: 'auth' }
    default:
      if (!page || page === 'home') return { name: 'home' }
      return { name: '404' }
  }
}
