import { Layout, Menu, Button } from 'antd'
import {
  GiftOutlined,
  BarChartOutlined,
  FileTextOutlined,
  PictureOutlined,
  SettingOutlined,
  AuditOutlined,
  ArrowLeftOutlined,
  FolderOpenOutlined,
  TagsOutlined,
  RobotOutlined,
  ReadOutlined,
  HistoryOutlined,
  SearchOutlined,
  TeamOutlined,
} from '@ant-design/icons'
import NoteTheme from '../../components/Layout/NoteTheme'
import AISettings from './components/AISettings'
import KnowledgeCenter from './components/KnowledgeCenter'
import MetadataTab from './components/MetadataTab'
import SettingsTab from './components/SettingsTab'
import ArticleReviewTab from './components/ArticleReviewTab'
import './admin-page.css'

import type { AdminTab as Tab } from '../../types/route'
import Dashboard from './components/Dashboard'
import OperationLogs from './components/OperationLogs'
import PostManager from './components/PostManager'
import ImageManager from './components/ImageManager'
import './workspace.css'
import SeoCenter from './components/SeoCenter'
import UserManager from './components/UserManager'
import HolidayManager from './components/HolidayManager'

const { Sider, Content } = Layout
export default function AdminPage({
  tab = 'dashboard',
  onWrite,
  onRead,
  onHome,
  onTab,
  onAIChange,
}: {
  onWrite: (id?: string) => void
  onRead: (id: string) => void
  tab?: Tab
  onHome: () => void
  onAIChange: (enabled: boolean) => void
  onTab: (tab: Tab) => void
}) {
  return (
    <div className="adminRoot">
      <Layout style={{ height: '100dvh', background: 'transparent' }}>
        <Sider width={240} className="adminSidebar">
          <div className="adminLogo">
            <Button
              type="text"
              icon={<ArrowLeftOutlined />}
              onClick={onHome}
              aria-label="返回博客"
              className="adminBackBtn"
            />
            <img src="/starlit-96.png" width="32" height="32" alt="" />
            <span>
              Starlit Notes<small>管理后台</small>
            </span>
            <NoteTheme />
          </div>
          <Menu
            mode="inline"
            selectedKeys={[tab]}
            onClick={({ key }) => onTab(key as Tab)}
            className="adminMenu"
            items={[
              {
                key: 'dashboard',
                className: 'adminGroupEnd',
                icon: <BarChartOutlined />,
                label: '数据看板',
              },
              { key: 'articles', icon: <FileTextOutlined />, label: '文章管理' },
              { key: 'images', icon: <PictureOutlined />, label: '图片管理' },
              { key: 'review', icon: <AuditOutlined />, label: '文章审核' },
              { key: 'users', icon: <TeamOutlined />, label: '用户管理' },
              { key: 'categories', icon: <FolderOpenOutlined />, label: '分类管理' },
              {
                key: 'tags',
                className: 'adminGroupEnd',
                icon: <TagsOutlined />,
                label: '标签管理',
              },
              { key: 'ai', icon: <RobotOutlined />, label: 'AI 配置' },
              { key: 'knowledge', icon: <ReadOutlined />, label: '知识库' },
              { key: 'logs', icon: <HistoryOutlined />, label: '日志管理' },
              { key: 'seo', icon: <SearchOutlined />, label: 'SEO 管理' },
              { key: 'holidays', icon: <GiftOutlined />, label: '节日管理' },
              { key: 'settings', icon: <SettingOutlined />, label: '系统设置' },
            ]}
          />
        </Sider>

        <Content key={tab} className="adminContent">
          {tab === 'dashboard' ? (
            <Dashboard onWrite={onWrite} onRead={onRead} onManage={() => onTab('articles')} />
          ) : tab === 'articles' ? (
            <PostManager onWrite={onWrite} onRead={onRead} />
          ) : tab === 'images' ? (
            <ImageManager />
          ) : tab === 'users' ? (
            <UserManager />
          ) : tab === 'logs' ? (
            <OperationLogs />
          ) : tab === 'knowledge' ? (
            <KnowledgeCenter />
          ) : tab === 'ai' ? (
            <AISettings onSaved={onAIChange} />
          ) : tab === 'tags' || tab === 'categories' ? (
            <MetadataTab key={tab} kind={tab} />
          ) : tab === 'seo' ? (
            <SeoCenter onWrite={onWrite} />
          ) : tab === 'holidays' ? (
            <HolidayManager />
          ) : tab === 'settings' ? (
            <SettingsTab />
          ) : (
            <ArticleReviewTab />
          )}
        </Content>
      </Layout>
    </div>
  )
}
