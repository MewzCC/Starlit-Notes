export type StationId = (typeof travelStops)[number]['id']
export const islandSize = { width: 104, depth: 96 }
export type ResidentTelemetry = {
  id: string
  name: string
  kind: string
  x: number
  z: number
  hp: number
  recovering: boolean
  motion?: 'walking' | 'ragdoll' | 'getting-up'
  bodyParts?: number
  jointError?: number
  tilt?: number
  physicalParts?: number
  activity?: 'wandering' | 'resting' | 'ragdoll' | 'getting-up'
  gaitPhase?: number
  legAngles?: number[]
}
export const stations = [
  {
    id: 'about',
    name: '灯塔 / 关于我',
    building: [-25, 16.5, -23],
    en: 'THE LIGHTHOUSE',
    icon: '◉',
    x: -17,
    z: -17,
    color: '#ffbd69',
    description: '每一座岛，都有一个故事。认识这座小岛的主人。',
  },
  {
    id: 'work',
    name: '车库 / 创作实验',
    building: [24, 10, -25],
    en: 'MAKER GARAGE',
    icon: '⚒',
    x: 17,
    z: -17,
    color: '#81dbc5',
    description: '好奇心是引擎，代码是零件。这里停放我的技术探索。',
  },
  {
    id: 'notes',
    name: '书店 / 文章',
    building: [25, 11, 23],
    en: 'LITTLE BOOKSHOP',
    icon: '▤',
    x: 17,
    z: 17,
    color: '#ff9580',
    description: '一些代码，一些生活，一些值得绕路的想法。',
  },
  {
    id: 'guestbook',
    name: '邮局 / 留言',
    building: [-25, 11, 23],
    en: 'POST OFFICE',
    icon: '✉',
    x: -17,
    z: 17,
    color: '#a6bafa',
    description: '旅途愉快。临走之前，留一张明信片吧。',
  },
] as const
// The outer loop also has stops. Their buildings are part of the island scenery.
export const travelStops = [
  ...stations,
  {
    id: 'category',
    name: '风车 / 分类',
    building: [-9, 10, -24],
    en: 'THE WINDMILL',
    icon: '✶',
    x: -7,
    z: -18,
    color: '#ffdc7c',
    description: '沿着风向，把文章分门别类。',
  },
  {
    id: 'tag',
    name: '集市 / 标签',
    building: [46, 5, 13],
    en: 'HARBOR MARKET',
    icon: '#',
    x: 40,
    z: 13,
    color: '#81e7f8',
    description: '逛一逛港口集市，把喜欢的话题带走。',
  },
  {
    id: 'archive',
    name: '营地 / 归档',
    building: [-12, 4, 40],
    en: 'CAMPFIRE ARCHIVE',
    icon: '△',
    x: -12,
    z: 35,
    color: '#ffc49a',
    description: '围着篝火，按时间翻看一路写下的故事。',
  },
  {
    id: 'search',
    name: '瞭望台 / 搜索',
    building: [17.7, 6, -29],
    en: 'THE LOOKOUT',
    icon: '⌕',
    x: 18,
    z: -36,
    color: '#9ec5ff',
    description: '从海岸线开始，找一篇想读的文章。',
  },
  {
    id: 'home',
    name: '广场 / 首页',
    building: [0, 5, 0],
    en: 'ISLAND PLAZA',
    icon: '✦',
    x: -7,
    z: 0,
    color: '#90ead8',
    description: '看看这一站收集到的旅行印章，或者回到全岛鸟瞰。',
  },
] as const
export const spawn = { x: 0, y: 1.1, z: 8 }
export const tokens = [
  [0, 15],
  [10, 18],
  [18, 8],
  [18, -6],
  [9, -18],
  [-5, -18],
  [-18, -7],
  [-18, 5],
] as const
export type DriveInput = { throttle: number; steer: number; brake: boolean; boost: boolean }
export type IslandTelemetry = {
  snowCover?: number
  intro?: number
  introPhase?: 'orbit' | 'approach' | 'landed'
  hour?: number
  daylight?: number
  y: number
  x: number
  z: number
  yaw: number
  speed: number
  nearest: StationId | null
  collected: number
  visited: StationId[]
  fps: number
  residents: ResidentTelemetry[]
  hits: number
  lastHit: { name: string; damage: number; hp: number } | null
}
export type IslandPin = StationId | 'mailbox'
export type IslandSettings = {
  unread?: number
  realHour?: number
  weather?: import('../../api/island').Conditions['weather']
  decoration?: import('../../api/island').Decoration
  enableGuestbook?: boolean
  dayCycle?: boolean
  fixedHour?: number
  breeze?: number
  viewpoint?: number
  follow?: string
  dark: boolean
  driving: boolean
  overview: boolean
  paused: boolean
  reading?: boolean
  quality: 'auto' | 'high' | 'low'
  sound: boolean
}
export const initialTelemetry: IslandTelemetry = {
  y: spawn.y,
  x: spawn.x,
  z: spawn.z,
  yaw: 0,
  speed: 0,
  nearest: null,
  collected: 0,
  visited: [],
  fps: 0,
  residents: [],
  hits: 0,
  lastHit: null,
}
