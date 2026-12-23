# Starlit Notes · 海岛场景制作说明

## 看场景

用 Blender 5.3 打开 [Drift-Island.blend](Drift-Island.blend)。默认视图为全岛鸟瞰，实体预览显示顶点绘色。按空格播放动画，用渲染视图查看时间、光照和水面，或按 F12 渲染当前机位。

时间线按 24 帧每秒播放，1 到 1440 帧构成一分钟的循环。第 1、361、721、1081 帧依次为正午、傍晚、午夜和清晨。第 1441 帧与首帧衔接。

- 在大纲视图中选相机，按 Ctrl + 小键盘 0 切到对应视角。除 Birdseye 外，另有画师、守望员、旅行车、灯塔、书店、港口、北岸和海豚湾八个机位。
- 每位岛民的头、躯干和四肢围绕各自关节组织，父对象以 Resident 开头。形态键控制眼睛、辫子、耳朵、叶片等细节。车身、玻璃、灯和四个轮胎分开编辑。
- 海风、帆船、海鸟、海豚、太阳、月亮和路灯有时间线动画。岛民寻路、步态、碰撞恢复、汽车驾驶和相机跟随由网页实时计算。网页默认八分钟一个昼夜，可以固定时刻。

## 在浏览器中查看

从 `blog-front` 运行 `npm run demo -- --host 127.0.0.1 --port 4173`。访问 [本地演示](http://127.0.0.1:4173/)，可跳过开场。演示使用本地模拟数据。

正常播放约 19.6 秒。开场从卫星轨道向海面推进，岛屿与球面共用相机和深度缓冲。太空视角只绘制地球、云层和卫星，岛屿模型在镜头进入云层后才参与绘制。云层在所有纬度采样同一个三维噪声场，随海风移动。最后 5.6 秒沿用由中心向外散云的时间曲线。系统开启减少动态效果时会缩短开场。

用 Playwright CLI 运行 `scripts/island/cloud-arrival.js` 可检查桌面和竖屏下的穿云过程。脚本验证相机依次经过云上、云中和云下，检查太空中是否隐藏了小岛、出云时岛屿是否在画面内，并记录起飞后有无追加模型或 WASM 请求。

| 入口             | 操作                                                                 |
| ---------------- | -------------------------------------------------------------------- |
| 时钟             | 在自动昼夜与固定时间之间切换。右侧滑杆可设置具体分钟和海风强度       |
| 相机或 P         | 打开取景器。驾驶中从旅行车开始，首页从鸟瞰开始                       |
| 左右键或机位箭头 | 在九个风景机位间切换，或在九位岛民间切换跟拍                         |
| 画面             | 拖动环视，滚轮或双指缩放。H 隐藏或恢复工具，Esc 退出                 |
| 快门             | 当前场景按画布尺寸生成不带界面的本地 PNG                             |
| 岛民图鉴         | 拖动或用方向键查看模型。「看座驾」切换到海风号，「跟拍」进入实景镜头 |

## 重新生成

下列命令从 `blog-front` 运行。先按项目要求安装 Node 依赖，再使用 Blender 5.3.1。脚本通过 PATH 调用 Node 和项目本地的 meshoptimizer。在 PowerShell 中，Blender 未加入 PATH 时可将开头的 `blender` 换成 `& 'D:\Blender\blender.exe'`。

```bash
blender --background --factory-startup --python-exit-code 1 --python scripts/island/studio/pipeline.py -- --master --render
blender --background --factory-startup --python-exit-code 1 --python scripts/island/studio/pipeline.py -- --art
```

**重建会替换同名产物。** 建模源定义在 [scripts/island/studio](../scripts/island/studio)。在 Blender 中直接编辑后，请另存一份以保留手工修改。网页加载独立导出的 GLB，保存 .blend 不会自动改写网页资产。可在最后追加 `--draft`，把试制品输出到仓库的 `output/playwright`。

| 参数          | 生成内容                                                       |
| ------------- | -------------------------------------------------------------- |
| 无参数        | 只导出网页主场景 `public/assets/island/archipelago.glb`        |
| `--master`    | 同时保存动画和机位到 `art/Drift-Island.blend`                  |
| `--render`    | 同时渲染鸟瞰图 `output/playwright/tide-sculpt.png`             |
| `--art`       | 导出主场景、图鉴和车库展品，渲染 10 张角色与车辆图、9 张站点图 |
| `--people`    | 单独生成图鉴所需的 `characters.glb` 和 `people/*.webp`         |
| `--postcards` | 导出主场景、车库 `exhibits.glb` 和站点明信片                   |

### 模型约定

- 建模脚本用米作单位，Y 向上，角色面朝 +Z。Blender 内部坐标为 `(x, -z, y)`。站点与角色初始位置分别对应网页的 `island.ts` 和 `residents.ts`。
- `geometry.py` 构造网格和绘色。形状定义分散在 `terrain.py`、`town.py`、`props.py`、`people.py` 和 `rover.py`。动画母版由 `master.py` 组装。
- `Paint` 为顶点颜色。`Dynamics` 使用 UV0 保存风动、表情、瀑布流向或有正负号的离岸距离。不要将这些值压到 0 到 1 的范围内。水面、可动关节与树冠的阴影使用和可见网格匹配的变形参数。
- `Beaches` 对象附带碰撞体、灯位和数量信息。移动道具时同步修改其碰撞数据，并保留动态物件的关联名称。海风号和九位岛民在主场景保留独立部件，图鉴另用合并的轻量模型。
- 网页加载时，`footing.ts` 从路面、标线和路缘的三角面采样高度，`stride.ts` 根据脚底落点计算髋、膝和踝的姿态。修改人物腿长或鞋底后，应同时检查步幅、足底贴地和关节旋转中心。
- 岛民受撞时由 Rapier 接管六个部件。每位岛民使用独立碰撞组，避免自己的手脚被躯干挤开，同时保留与车辆、地面和其他岛民的碰撞。
- `pipeline.py` 先导出几何与元数据，`pack.mjs` 做 Meshopt 压缩。网页用 Three.js 解码并对重复植被使用实例化绘制。源文件中的时间线不进入网页初始下载。

## 校验

```bash
npm run verify:island
blender --background --factory-startup art/Drift-Island.blend --python-exit-code 1 --python scripts/island/studio/verify.py
npm test
npm run build
```

第一项直接解码三个 GLB，核对索引、顶点、站点、关节、风动数据、碰撞与预览图。第二项重新打开存盘文件，检查机位是否被遮挡、昼夜切换、表情、波动和循环接缝。给第二条命令追加 `-- --render` 可渲染九个机位的检查图。

`npm test` 包括 [关节碰撞测试](../scripts/island/studio/rigs.test.ts)。它读取正式导出的主场景，对九位岛民各模拟 12 次不同角度、速度的撞击，检查身体是否翻转、关节是否脱离。

启用本地演示和已打开的 Playwright CLI 会话后，可从仓库根目录执行 `playwright-cli run-code --filename blog-front/scripts/island/studio-tour.js`，通过页面控件验证灯光、风力、相机、岛民跟拍、照片导出和返回驾驶。
