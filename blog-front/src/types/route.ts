export type AdminTab =
  | 'holidays'
  | 'users'
  | 'dashboard'
  | 'seo'
  | 'articles'
  | 'images'
  | 'logs'
  | 'ai'
  | 'knowledge'
  | 'tags'
  | 'categories'
  | 'settings'
  | 'review'
export type Route =
  | { name: 'home' }
  | { name: 'plaza' }
  | { name: 'library' }
  | { name: 'experiments' }
  | { name: 'article'; params: { id: string } }
  | { name: 'category'; params: { id: string; name: string } }
  | { name: 'tag'; params: { id: string; name: string } }
  | { name: 'search'; params: { query: string } }
  | { name: 'archive' }
  | { name: 'guestbook' }
  | { name: 'notifications' }
  | { name: 'about' }
  | { name: 'editor'; params?: { id: string } }
  | { name: 'auth' }
  | { name: 'user'; params?: { tab: 'profile' | 'history' | 'favorites' | 'settings' } }
  | { name: 'admin'; params?: { tab: AdminTab } }
  | { name: '404' }
