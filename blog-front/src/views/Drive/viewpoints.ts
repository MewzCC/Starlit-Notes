// Camera targets use the same Y-up metre coordinates as the exported island.
export const viewpoints = [
  { name: '全岛鸟瞰', focus: [0, -2, 0], angle: 0.64, pitch: 0.687, radius: 225, portrait: 201 },
  { name: '白帆港', focus: [61, 2.15, 12], angle: 0.964, pitch: 0.32, radius: 45.7, portrait: 36 },
  {
    name: '海岬灯塔',
    focus: [-25, 7.27, -23],
    angle: 0.689,
    pitch: 0.21,
    radius: 31,
    portrait: 14,
  },
  {
    name: '街角书店',
    focus: [25, 4.02, 23],
    angle: -0.426,
    pitch: 0.26,
    radius: 22.7,
    portrait: 16,
  },
  {
    name: '风车花园',
    focus: [-9, 4.56, -24],
    angle: 0.427,
    pitch: 0.225,
    radius: 21.83,
    portrait: 13,
  },
  {
    name: '日落海滩',
    focus: [29, 1.97, 58.7],
    angle: 1.285,
    pitch: 0.136,
    radius: 29,
    portrait: 16,
  },
  {
    name: '雾岬瀑布',
    focus: [-48.5, 3.65, -62.3],
    angle: -2.83,
    pitch: 0.286,
    radius: 39,
    portrait: 28,
  },
  {
    subject: 'pod',
    name: '海豚湾',
    focus: null,
    angle: 0.183,
    pitch: 0.192,
    radius: 17.6,
    portrait: 13.8,
  },
  {
    subject: 'vehicle',
    name: '环岛旅行车',
    focus: null,
    angle: -0.737,
    pitch: 0.269,
    radius: 6.65,
    portrait: 6.24,
  },
] as const
// Character portraits share this framing, scaled by the exported rig's height.
export const portrait = { focus: null, angle: -0.43, pitch: 0.179, radius: 2.243, portrait: 1.174 }
export const vehicleView = viewpoints.findIndex(
  (view) => view.focus === null && view.subject === 'vehicle',
)
export const podView = viewpoints.findIndex((view) => view.focus === null && view.subject === 'pod')
