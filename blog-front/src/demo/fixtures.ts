import type { ArticleDetail, Comment, GuestbookMessage, User } from '../types/api'

export const host: User = {
  id: 'host',
  name: 'Starlit Notes',
  avatar: '/starlit-180.png',
  bio: '写代码，也记录生活。喜欢把地图、光影和有趣的小交互放进浏览器。',
  socials: { github: 'https://github.com/MewzCC' },
}

export const visitor: User = {
  id: 'passenger',
  name: '小岛访客',
  avatar: '/starlit-180.png',
  roles: ['user'],
  bio: '在星夜随笔的小岛上兜风。',
}

const entries = [
  {
    id: 'crossing-clouds',
    title: '从地球到小岛，一镜到底的穿云实验',
    category: '创作实验',
    tags: ['Three.js', 'GLSL'],
    publishDate: '2026-12-08',
    views: 1362,
    summary: '把镜头放到云层里，看看一束光怎样穿过正在移动的水汽。',
    paragraphs: [
      [
        '从轨道开始',
        '最初的开场只有一层白色球壳。远处看还像模像样，一旦拉近，云就和地表黏在一起了。我先拆掉球壳，让云在地球上方占据一段真正的空间。',
      ],
      [
        '云也有厚度',
        '沿着镜头的方向取样。空气稀薄的地方露出海蓝色，层层叠加的云墙挡住远方，再沿着光照的方向采样一次，云背面便有了阴影。',
      ],
      [
        '最后几秒',
        '降落的终点一直是海面。同一条镜头轨迹从太空缓缓穿到灯塔上空，云缝慢慢打开，沿岸的灯才一点点浮现。',
      ],
    ],
  },
  {
    id: 'make-an-island',
    title: '给小岛捏一座会发光的灯塔',
    category: '创作实验',
    tags: ['Blender', '建模'],
    publishDate: '2026-11-23',
    views: 2846,
    summary: '用简单的几何体、圆角和柔光，把海边的路标做成一枚小小的纪念品。',
    paragraphs: [
      [
        '先看轮廓',
        '从一个上小下大的圆台起步。把它切成六段，刷上红白相间的油漆。先在远处观察轮廓，再决定窗户和栏杆做多大。',
      ],
      [
        '把光留在窗里',
        '塔顶用暖黄色，栏杆和门框用很深的海军蓝。缩成小图以后，明暗关系依然能让人找到入口。',
      ],
      [
        '一张到站明信片',
        '我在底座边缘加了一截木栈桥，又停了一艘帆船。希望每次靠岸，都像在旅行手帐里多贴了一张照片。',
      ],
    ],
  },
  {
    id: 'drive-by-touch',
    title: '一根摇杆，怎么开好一辆小车？',
    category: '前端开发',
    tags: ['交互设计', 'React'],
    publishDate: '2026-10-15',
    views: 908,
    summary: '从手指落下的位置出发，重新设计手机上的转向、刹车和倒车。',
    paragraphs: [
      [
        '先让车停稳',
        '摇杆中心留出一点空隙，手指轻微抖动时，车仍然安静地停着。只有离开这块区域，方向和速度才开始改变。',
      ],
      [
        '同一只手',
        '纵向位移控制油门，横向位移控制方向。手指向下推时先减速，等车停稳再倒车。松手后圆盘回到中心，车辆短暂刹车。',
      ],
      [
        '意外离开',
        '切换应用、打开地图、手指滑出屏幕，都会中断操作。每个出口都要清空输入，下一次回来才不会突然冲出去。',
      ],
    ],
  },
  {
    id: 'night-sea',
    title: '沿着海岸线，等一场缓慢的日落',
    category: '生活随笔',
    tags: ['海边', '旅行'],
    publishDate: '2026-09-04',
    views: 517,
    summary: '黄昏的海面从薄荷绿变成深蓝，码头上第一盏小灯亮起来了。',
    paragraphs: [
      [
        '下午六点',
        '风从港口吹过来，码头上有几根木板被晒得发白。一只海鸟绕着小船飞了两圈，在水面投下短短的影子。',
      ],
      ['晚一点', '等到远山只剩轮廓，海水忽然蓝得很深。路灯接连亮起，沿着防波堤画了一条虚线。'],
    ],
  },
  {
    id: 'responsive-camera',
    title: '横过来，竖过去，镜头该往哪儿放',
    category: '前端开发',
    tags: ['Three.js', '响应式'],
    publishDate: '2025-12-18',
    views: 1835,
    summary: '给宽屏留出侧边文字区，给窄屏留出手指能舒服够到的操作区。',
    paragraphs: [
      [
        '构图的空白',
        '同一个视角在宽屏上很开阔，到了手机上却只能看见半座岛。我把画布分成介绍、景物、操作三个部分，先算出景物可以使用多少空间。',
      ],
      [
        '转动以后',
        '拖动镜头时，让介绍区始终留在镜头左边。把偏移量沿着相机自己的横轴施加，转到哪一面，灯塔和书店都能留在视野里。',
      ],
    ],
  },
  {
    id: 'letters',
    title: '把一封信留在蓝屋顶下',
    category: '生活随笔',
    tags: ['小岛', '旅行'],
    publishDate: '2025-08-16',
    views: 725,
    summary: '小岛的邮局没有固定的营业时间，路过的人可以随时投递一张明信片。',
    paragraphs: [
      [
        '一个小小的入口',
        '邮局在环岛路的转角，屋顶是海水的颜色。站在门口，可以看到一艘船正在靠岸。',
      ],
      [
        '写给下一个人',
        '如果有人问起这里有什么好玩的，我会把灯塔、书店和转弯时的风都写在明信片上，留给下一个登岛的人。',
      ],
    ],
  },
]

const guest = (name: string): User => ({ id: name, name, avatar: '' })
export const letters: GuestbookMessage[] = [
  {
    id: 'hello',
    user: guest('小满'),
    content: '最喜欢夜里的灯塔。坐在码头看了一会儿，才发现海浪一直在动。',
    createdAt: '2026-12-12',
  },
  {
    id: 'hi',
    user: guest('阿远'),
    content: '用手机绕岛一圈，找到了那只小鸭子！',
    createdAt: '2026-12-09',
  },
]
export const comments: Record<string, Comment[]> = {
  'make-an-island': [
    {
      id: 'island-light',
      user: guest('阿远'),
      content: '灯塔亮起来的瞬间，真的很像回家。',
      createdAt: '2026-12-09',
      likes: 1,
      replies: [],
    },
  ],
  'drive-by-touch': [
    {
      id: 'wheel',
      user: guest('晴子'),
      content: '试了下手机上的摇杆，转弯顺手多了。',
      createdAt: '2026-12-08',
      likes: 2,
      replies: [],
    },
  ],
  'crossing-clouds': [
    {
      id: 'c1',
      user: guest('小满'),
      content: '进云以后看见海面那几秒很像坐在飞机窗边。',
      createdAt: '2026-12-10',
      likes: 3,
      replies: [],
    },
  ],
}
export const articles: ArticleDetail[] = entries.map(({ paragraphs, ...entry }, i) => ({
  ...entry,
  author: host,
  cover: '',
  likes: [67, 102, 33, 11, 85, 27][i],
  comments: comments[entry.id]?.length ?? 0,
  favorites: 10 + i,
  isLiked: false,
  isFavorited: false,
  content: paragraphs.map(([heading, body]) => '## ' + heading + '\n\n' + body).join('\n\n'),
}))
const count = (names: string[]) =>
  [...new Set(names)].map((name) => ({
    id: name,
    name,
    count: names.filter((n) => n === name).length,
  }))
export const categories = count(entries.map((a) => a.category))
export const tags = count(entries.flatMap((a) => a.tags))
host.stats = { articles: articles.length, categories: categories.length, tags: tags.length }
