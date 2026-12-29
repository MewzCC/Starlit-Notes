import { Layout, Menu, Button } from 'antd'
import {
  SettingOutlined,
  AuditOutlined,
  ArrowLeftOutlined,
  FolderOpenOutlined,
  TagsOutlined,
} from '@ant-design/icons'
import NoteTheme from '../../components/Layout/NoteTheme'
import MetadataTab from './components/MetadataTab'
import SettingsTab from './components/SettingsTab'
import ArticleReviewTab from './components/ArticleReviewTab'
import './admin-page.css'

const { Sider, Content } = Layout

type Tab = 'settings' | 'review' | 'categories' | 'tags'
export default function AdminPage({
  tab = 'settings',
  onHome,
  onTab,
}: {
  tab?: Tab
  onHome: () => void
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
              { key: 'settings', icon: <SettingOutlined />, label: '系统设置' },
              { key: 'review', icon: <AuditOutlined />, label: '文章审核' },
              { key: 'categories', icon: <FolderOpenOutlined />, label: '分类管理' },
              { key: 'tags', icon: <TagsOutlined />, label: '标签管理' },
            ]}
          />
        </Sider>

        <Content className="adminContent">
          {tab === 'tags' || tab === 'categories' ? (
            <MetadataTab key={tab} kind={tab} />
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
