import { Button } from 'antd'
import { ArrowLeftOutlined } from '@ant-design/icons'
import IslandHeader from '../../components/Layout/IslandHeader'
import type { Route } from '../../types/route'
import './not-found.css'

export default function NotFoundPage({ onNavigate }: { onNavigate: (route: Route) => void }) {
  return (
    <main className="journalMain notFoundRoot">
      <IslandHeader station="about" label="404 · 页面不存在" title="航线偏了">
        <p>这条链接没有通往任何站点。</p>
        <div className="journalTools">
          <Button
            type="text"
            rootClassName="uiAction"
            className="journalAction"
            onClick={() => onNavigate({ name: 'home' })}
          >
            <ArrowLeftOutlined />
            返回首页
          </Button>
          <Button
            type="text"
            rootClassName="uiAction"
            className="journalChip"
            onClick={() => onNavigate({ name: 'archive' })}
          >
            查看文章
          </Button>
        </div>
      </IslandHeader>
    </main>
  )
}
