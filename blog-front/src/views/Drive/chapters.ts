import {
  HomeOutlined,
  SearchOutlined,
  EnvironmentOutlined,
  TagsOutlined,
  HistoryOutlined,
  IdcardOutlined,
  BuildOutlined,
  BookOutlined,
  MailOutlined,
} from '@ant-design/icons'
import type { Route } from '../../types/route'
import type { ArticleSummary } from '../../types/api'
import { travelStops, type StationId } from './island'

export const chapterOrder: StationId[] = [
  'home',
  'notes',
  'work',
  'category',
  'tag',
  'archive',
  'guestbook',
  'about',
  'search',
]
export const navTitles: Record<StationId, string> = {
  home: '首页',
  notes: '文章',
  work: '创作',
  category: '分类',
  tag: '标签',
  archive: '归档',
  guestbook: '留言板',
  about: '关于',
  search: '搜索',
}
export const stationSymbols = {
  home: HomeOutlined,
  search: SearchOutlined,
  category: EnvironmentOutlined,
  tag: TagsOutlined,
  archive: HistoryOutlined,
  about: IdcardOutlined,
  work: BuildOutlined,
  notes: BookOutlined,
  guestbook: MailOutlined,
}
export const stationCard: Record<StationId, { action: string; preview: string; open: string }> = {
  home: { action: '查看印章', preview: '本次旅程', open: '查看我的印章册' },
  notes: { action: '翻开书架', preview: '书店新上架', open: '查看全部文章' },
  work: { action: '转动展台', preview: '车库实验笔记', open: '查看创作实验' },
  category: { action: '展开地图', preview: '风车航线', open: '浏览全部分类' },
  tag: { action: '挑选吊牌', preview: '集市热门话题', open: '逛逛话题集市' },
  archive: { action: '点亮篝火', preview: '营地时间线', open: '按年份浏览文章' },
  guestbook: { action: '打开信箱', preview: '邮局来信', open: '写一张明信片' },
  about: { action: '翻阅护照', preview: '灯塔守护人', open: '认识完整的我' },
  search: { action: '搜索文章', preview: '瞭望台线索', open: '去瞭望台找文章' },
}

export const chapters: Record<StationId, Route> = {
  home: { name: 'plaza' },
  search: { name: 'search', params: { query: '' } },
  about: { name: 'about' },
  work: { name: 'experiments' },
  notes: { name: 'library' },
  guestbook: { name: 'guestbook' },
  category: { name: 'category', params: { id: 'all', name: '全部分类' } },
  tag: { name: 'tag', params: { id: 'all', name: '标签' } },
  archive: { name: 'archive' },
}

export function chapterFor(route: Route): StationId {
  switch (route.name) {
    case 'notifications':
      return 'guestbook'
    case 'auth':
    case 'user':
      return 'about'
    default:
      return travelStops.find((stop) => chapters[stop.id].name === route.name)?.id ?? 'notes'
  }
}

export const titles: Record<StationId, string> = {
  home: '岛屿广场',
  notes: '文章书架',
  work: '创作实验',
  category: '文章分类',
  tag: '话题标签',
  archive: '时光归档',
  about: '关于我',
  guestbook: '留言板',
  search: '站内搜索',
}

export const isExperiment = (a: ArticleSummary) =>
  /创作|实验|技术|开发|交互|编程|建模|WebGL|Three\.js|Blender/i.test(
    [a.category, a.title, ...(a.tags || [])].join(' '),
  )
