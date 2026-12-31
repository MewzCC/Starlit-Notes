# API 接口文档

本文档描述了博客系统前端与后端交互的所有 API 接口。

## 基础信息

- **Base URL**: `/api` (所有接口均基于此路径)
- **响应格式**: JSON
- **认证方式**: 在 HTTP Header 中携带 `Authorization: Bearer <token>`

所有接口返回的数据结构遵循统一格式：

```typescript
interface ApiResponse<T = any> {
  code: number;      // 状态码，200 表示成功
  message: string;   // 响应消息或错误描述
  data: T;           // 实际数据内容
}
```

---

## 1. 认证模块 (Auth)

### 1.1 用户登录
- **URL**: `/auth/login`
- **Method**: `POST`
- **描述**: 用户登录接口
- **Request Body**:
  ```json
  {
    "username": "admin",
    "password": "password"
  }
  ```
- **Response Data (`AuthResponse`)**:
  ```json
  {
    "token": "jwt_token_string",
    "user": { ... } // User 对象
  }
  ```

### 1.2 用户登出
- **URL**: `/auth/logout`
- **Method**: `POST`
- **描述**: 退出登录
- **Response Data**: `null`

### 1.3 获取当前用户信息
- **URL**: `/auth/me`
- **Method**: `GET`
- **描述**: 获取当前登录用户的详细信息
- **Response Data**: `User` 对象

### 1.4 更新用户信息
- **URL**: `/auth/me`
- **Method**: `PUT`
- **描述**: 更新当前用户的资料
- **Request Body**: `Partial<User>` (User 对象的子集)
- **Response Data**: 更新后的 `User` 对象

---

## 2. 文章模块 (Article)

### 2.1 获取文章列表
- **URL**: `/articles`
- **Method**: `GET`
- **描述**: 分页获取文章列表，支持筛选
- **Query Parameters**:
  - `page`: 当前页码 (默认 1)
  - `pageSize`: 每页数量 (默认 10，最大 100)
  - `keyword`: 搜索关键字 (可选)
  - `category`: 分类 ID 或名称 (可选)
  - `tag`: 标签 ID 或名称 (可选)
  - `feed=true` 用于经典首页、海岛书店和书架。未指定分类、标签、关键词或收藏筛选时，全站置顶文章排在第一位并返回 `pinned: true`。置顶文章计入分页及总数，后续页也应携带此参数。
- **Response Data (`ArticleListResponse`)**:
  ```json
  {
    "list": [ ... ], // ArticleSummary 数组
    "total": 100     // 总记录数
  }
  ```

#### 管理全站置顶

- 管理员通过 `GET /admin/posts` 查看置顶状态，当前置顶文章优先显示。
- `POST /admin/articles/:id/pin` 将一篇已发布文章设为唯一置顶，自动替换上一条。下架、驳回或删除后自动撤销，重新发布不会恢复置顶。
- `POST /admin/articles/:id/unpin` 仅取消指定文章的置顶，不影响其他文章。两个写入接口均限管理员使用，无需请求体。

### 2.2 获取文章详情
- **URL**: `/articles/:id`
- **Method**: `GET`
- **描述**: 获取单篇文章的详细内容
- **Path Parameters**:
  - `id`: 文章 ID
- **Response Data**: `ArticleDetail` 对象

### 2.3 获取文章评论
- **URL**: `/articles/:id/comments`
- **Method**: `GET`
- **描述**: 获取指定文章的评论列表
- **Path Parameters**:
  - `id`: 文章 ID
- **Response Data**: `Comment[]` (评论数组)

### 2.4 发布文章
- **URL**: `/articles`
- **Method**: `POST`
- **描述**: 发布一篇新文章
- **Request Body (`CreateArticleRequest`)**:
  ```json
  {
    "title": "文章标题",
    "content": "Markdown 内容",
    "summary": "摘要",
    "cover": "封面 URL（可选）",
    "category": "分类 ID 或名称",
    "tags": ["标签1", "标签2"]
  }
  ```
- **Response Data**: 新创建的 `ArticleDetail` 对象

### 2.5 点赞文章
- **URL**: `/articles/:id/like`
- **Method**: `POST`
- **描述**: 切换文章点赞状态（点赞/取消点赞）
- **Path Parameters**:
  - `id`: 文章 ID
- **Response Data**:
  ```json
  {
    "likes": 10,
    "isLiked": true
  }
  ```

### 2.6 收藏文章
- **URL**: `/articles/:id/favorite`
- **Method**: `POST`
- **描述**: 切换文章收藏状态（收藏/取消收藏）
- **Path Parameters**:
  - `id`: 文章 ID
- **Response Data**:
  ```json
  {
    "favorites": 5,
    "isFavorited": true
  }
  ```

---

## 3. 元数据模块 (Meta)

### 3.1 获取所有分类
- **URL**: `/meta/categories`
- **Method**: `GET`
- **描述**: 获取全站文章分类统计
- **Response Data**: `Category[]`

### 3.2 获取所有标签
- **URL**: `/meta/tags`
- **Method**: `GET`
- **描述**: 获取全站标签统计（标签云）
- **Response Data**: `Tag[]`

---

## 4. 留言板模块 (Guestbook)

### 4.1 获取留言列表
- **URL**: `/guestbook/messages`
- **Method**: `GET`
- **描述**: 获取留言板的所有留言
- **Response Data**: `GuestbookMessage[]`

### 4.2 发布留言
- **URL**: `/guestbook/messages`
- **Method**: `POST`
- **描述**: 发布一条新留言
- **Request Body**:
  ```json
  {
    "content": "留言内容"
  }
  ```
- **Response Data**: 新创建的 `GuestbookMessage` 对象

---

## 5. 公共/博主信息

### 5.1 获取博主资料
- **URL**: `/blogger/profile`
- **Method**: `GET`
- **描述**: 获取博主（管理员）的公开展示信息，用于侧边栏和关于页
- **Response Data**: `User` 对象

---

## 6. 数据类型定义

### User (用户)
```typescript
interface User {
  id: string;
  name: string;
  avatar: string;
  roles?: string[]; // 例如 ['admin', 'user']
  bio?: string;     // 个人简介
  socials?: {       // 社交链接
    github?: string;
    twitter?: string;
    bilibili?: string;
    douyin?: string;
    email?: string;
  };
  stats?: {         // 统计数据
    articles: number;
    tags: number;
    categories: number;
  };
}
```

### ArticleSummary (文章摘要)
```typescript
interface ArticleSummary {
  id: string;
  title: string;
  summary: string;
  cover: string;       // 封面图片 URL
  publishDate: string; // ISO 日期字符串
  views: number;
  likes: number;
  comments: number;
  tags: string[];
  category?: string;
  author: User;
}
```

### ArticleDetail (文章详情)
*继承自 ArticleSummary*
```typescript
interface ArticleDetail extends ArticleSummary {
  content: string;     // Markdown 原始内容
  favorites: number;
  isLiked: boolean;    // 当前用户是否点赞
  isFavorited: boolean;// 当前用户是否收藏
}
```

### CreateArticleRequest (发布文章请求)
```typescript
interface CreateArticleRequest {
  title: string;
  content: string;
  summary: string;
  cover?: string;
  category: string;
  tags: string[];
}
```

### Comment (评论)
```typescript
interface Comment {
  id: string;
  content: string;
  createdAt: string;
  user: User;
  likes: number;
  replies?: Comment[]; // 嵌套回复
}
```

### GuestbookMessage (留言)
```typescript
interface GuestbookMessage {
  id: string;
  content: string;
  createdAt: string;
  user: User;
}
```

## 个人阅读书架

以下路径以 `/api/reading` 为前缀，均使用登录账号，响应禁止缓存。演示模式使用本页内存。个人书架接口不写入管理操作日志，既有文章详情访问统计和日志策略不变。

| 请求 | 参数与响应 data |
| --- | --- |
| GET /settings | 返回 mode、epoch。初始为 unset、0。unset 仅标签页临时记录，enabled 同步，paused 停止记录 |
| PUT /settings | JSON 传入当前 epoch 和目标 mode（enabled 或 paused）。暂停时可附带 clear 为 true，同时删除全部进度及按日明细。返回新设置 |
| GET /articles/:id/state | 返回 mode、epoch、later、folderIds 和 progress。无进度为 null |
| PUT /articles/:id/progress | 传入 epoch、baseRevision（首次为 0）、writeId（UUID）、percent（0 到 100）和可选 anchor。visitOnly 为 true 时只记本次访问，保留原位置。返回 percent、anchor、lastReadAt、revision 和 lastWriteId |
| GET /history | 按最近阅读时间倒序。unfinished=true 排除已读完的文章 |
| DELETE /history/:id | JSON 传入 epoch，删除该篇全部阅读日期与进度，返回新设置 |
| DELETE /history | JSON 必须包含 epoch 和 all 为 true，清空历史，保留开关、收藏和稍后再读。返回新设置 |
| GET /later | 按加入时间倒序，附当前进度 |
| PUT /later/:id、DELETE /later/:id | 分别加入、移出稍后再读，重复操作幂等。返回 later 布尔值 |
| GET /folders | 返回 total、ungrouped、items。每组含 id、name 和 count。按可见收藏去重计数，同篇可在多个组内 |
| POST /folders、PUT /folders/:id | JSON 传入 name，新建或改名，返回 id 和 name。去首尾空白后 1 至 30 字，保留「全部」「未分组」，同账号重名返回 409 |
| DELETE /folders/:id | 删除本人分组及组内关联，保留收藏 |
| PUT /folders/:id/articles/:articleId、DELETE /folders/:id/articles/:articleId | 幂等加入或移出分组。未收藏返回 409，找不到本人分组返回 404 |
| GET /favorites | folder 可传 all（默认）、ungrouped 或分组 ID。按最近收藏时间倒序，附 folderIds |
| DELETE /favorites/:id | 幂等取消收藏，同时移出本人所有分组。保留待读和历史 |
| GET /calendar | 传 month（YYYY-MM），返回 today 和 days。仅列有记录的日期，每项为 date（YYYY-MM-DD）和 count |
| GET /days/:date/articles | date 为 YYYY-MM-DD，按当日最后阅读时间倒序。savedAt 是当天最后阅读时间，progress 为当前进度 |

历史、待读、收藏和日期明细接收 limit（默认 20，上限 50）和 cursor，返回 items、nextCursor（空串为末页）。每项含 id、title、cover、category、isFavorited、savedAt 和可选 progress 百分比。仅返回已发布文章。服务端按 UTC+8 自然日去重。

anchor 格式与 [一期方案](../docs/reading-center.md) 的请求示例一致。时间和百分比均不能替代版本比较。响应丢失时使用原 writeId 重试。设置变动或历史删除使旧 epoch 失效，收到 409 后重新读取状态并丢弃过期待发数据。仅文章 revision 冲突时由读者选择保留哪一端的位置。400 表示格式错误，403 表示需要登录，404 表示文章不可读。

### 书签、高亮与私人笔记

同样以 `/api/reading` 为前缀。所有操作按当前登录用户隔离，暂停和清空历史不影响标注。笔记仅按纯文本展示，禁止传入评论、助手上下文和分享链接。

| 请求 | 参数与响应 data |
| --- | --- |
| GET /marks | 可按 articleId、kind 或单条 id 筛选，limit 和 cursor 同其他书架列表。按 updatedAt、id 倒序，返回 items 和 nextCursor |
| POST /marks | 传客户端生成的 UUID id、articleId、kind，以及相应的 anchor、color、noteText。相同 ID 和相同内容重试返回原记录。返回 id、revision |
| PUT /marks/:id | 必传当前 revision，按类型提交 noteText 或 color，重新关联时传新 anchor。保留原类型及文章，返回 id 和新 revision |
| DELETE /marks/:id | JSON 传当前 revision，只删除该条标注 |

列表每项含 id、articleId、title、availability、kind、anchor、color、noteText、revision、updatedAt。可读文章为 available。下架时仅返回本人笔记并标记 hidden，永久删除后为 deleted。两者均不返回来源信息，articleId、title 为空串且 anchor 为 null。删除文章时服务端同步删除书签与高亮，保留本人笔记并递增版本。

- bookmark 传段落锚点。同一版本同一段限一个书签。
- highlight 传选句锚点和颜色 gold、mint、rose、blue 之一。与已有高亮重叠时返回 409，相同选区改色使用 PUT。
- note 传 1 至 5000 字的非空 noteText。整篇笔记的 anchor 为 null，段落与选句笔记分别使用对应锚点。
- anchor 复用进度锚点。段落可附 excerpt（最多 120 字）。选句附 start、end（渲染后段落文本的 UTF-16 半开区间）、exact（最多 500 字）、prefix 和 suffix（各最多 32 字）。保留原始空白。
- 参数错误返回 400，无权访问他人记录按 404 处理。遇到版本冲突 409 时保留本地草稿，通过 GET /marks?id=… 读取最新版本供核对。
