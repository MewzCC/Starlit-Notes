import { Button, Typography } from 'antd'
import {
  SyncOutlined,
  ArrowRightOutlined,
  GithubOutlined,
  MailOutlined,
  LinkOutlined,
  TwitterOutlined,
} from '@ant-design/icons'
import { useEffect, useState } from 'react'
import { useJournalState } from '../Drive/journalState'
import { getBloggerProfile } from '../../api/user'
import IslandHeader from '../../components/Layout/IslandHeader'
import { useSettingsStore } from '../../stores/settingsStore'
import type { User } from '../../types/api'
import type { Route } from '../../types/route'
import './about-page.css'

const stack = ['React', 'TypeScript', 'Three.js', 'Blender', 'Gin', 'Redis', 'MySQL', 'Docker']

const snapshots = [
  ['4', '写代码的下午'],
  ['5', '海边的电车'],
  ['3', '日落时分'],
]
function PhotoStack() {
  const [index, setIndex] = useState(0)
  return (
    <Button
      type="text"
      rootClassName="uiAction"
      className="profileStack"
      aria-label="切换照片"
      onClick={() => setIndex((i) => (i + 1) % snapshots.length)}
    >
      {snapshots.map(([photo, title], i) => (
        <span
          key={photo}
          data-order={(i - index + snapshots.length) % snapshots.length}
          aria-hidden={index !== i}
        >
          <img src={'/notes/' + photo + '.webp'} alt="" />
          <em>{title}</em>
          <SyncOutlined />
        </span>
      ))}
    </Button>
  )
}

export default function AboutPage({ onNavigate }: { onNavigate: (route: Route) => void }) {
  const [profile, setProfile] = useState<User | null>(null)
  const { enableSocials, enableGuestbook, presentation } = useSettingsStore()
  const island = presentation === 'island'
  const [reversed, setReversed] = useJournalState('passport', false)

  useEffect(() => {
    let active = true
    getBloggerProfile(true)
      .then(({ data }) => {
        if (active && data.code === 200) setProfile(data.data)
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [])
  const socials = profile?.socials
  const links = [
    { label: 'GitHub', url: socials?.github, Icon: GithubOutlined },
    { label: 'Twitter', url: socials?.twitter, Icon: TwitterOutlined },
    { label: '哔哩哔哩', url: socials?.bilibili, Icon: LinkOutlined },
    { label: '抖音', url: socials?.douyin, Icon: LinkOutlined },
    { label: '邮箱', url: socials?.email && 'mailto:' + socials.email, Icon: MailOutlined },
  ].filter((link) => link.url && /^(?:https?:\/\/|mailto:)/i.test(link.url))
  return (
    <main className="journalMain aboutRoot">
      {!island && <PhotoStack />}
      <IslandHeader
        station="about"
        label="ABOUT · 灯塔"
        title={
          island ? (
            '灯塔守护人的护照'
          ) : (
            <>
              <img className="profilePortrait" src={profile?.avatar || '/starlit-180.png'} alt="" />
              你好，我是
              <br />
              <em>{profile?.name || 'Starlit Notes'}</em>
            </>
          )
        }
      >
        {island && (
          <Button
            type="text"
            rootClassName="uiAction"
            className="islandPassport"
            aria-label="翻转个人护照"
            aria-pressed={reversed}
            onClick={() => setReversed((v) => !v)}
          >
            <span className="islandPassport__body">
              <span className="islandPassport__front" aria-hidden={reversed}>
                <span className="islandPassport__photo">
                  <img src={profile?.avatar || '/starlit-180.png'} alt="" />
                </span>
                <span className="islandPassport__data">
                  <small>STARLIT NOTES · PASSPORT</small>
                  <strong>{profile?.name || 'Starlit Notes'}</strong>
                  <span>岛主 · 创作者</span>
                </span>
                <span className="islandPassport__flip">
                  <SyncOutlined /> 翻面
                </span>
              </span>
              <span className="islandPassport__back" aria-hidden={!reversed}>
                <small>TRAVEL RECORDS</small>
                <span>
                  {profile?.stats?.articles ?? '–'} 篇文章 &nbsp;{' '}
                  {profile?.stats?.categories ?? '–'} 个分类 &nbsp; {profile?.stats?.tags ?? '–'}{' '}
                  个标签
                </span>
                <span className="islandPassport__flip">
                  <SyncOutlined /> 正面
                </span>
              </span>
            </span>
          </Button>
        )}
        <p>{profile?.bio || '一名喜欢打磨细节的全栈开发者，在这里记录产品、工程和日常思考。'}</p>
        {enableSocials && links.length > 0 && (
          <div className="aboutSocials">
            {links.map(({ url, label, Icon }) => (
              <Typography.Link key={label} href={url} target="_blank" rel="noopener noreferrer">
                <Icon />
                {label}
              </Typography.Link>
            ))}
          </div>
        )}
      </IslandHeader>
      <section className="aboutSection">
        <h2>
          <span>01</span>
          {island ? '这座小岛' : '关于博客'}
        </h2>
        <div>
          <p>
            {island
              ? '我把博客画成了一座可以开车逛的小岛。书店放着开发笔记和生活随笔，车库里是我做过的交互实验。你也可以顺着海岸开一圈，看灯塔在傍晚亮起来。'
              : '在这里记录开发笔记、交互实验和生活随笔。想换个方式逛逛，也可以从导航栏进入海岛模式。'}
          </p>
          <Button
            type="text"
            rootClassName="uiAction"
            className="journalChip"
            onClick={() => onNavigate({ name: 'archive' })}
          >
            浏览文章归档 {profile?.stats?.articles ? <small>{profile.stats.articles}</small> : null}
            <ArrowRightOutlined />
          </Button>
        </div>
      </section>
      <section className="aboutSection">
        <h2>
          <span>02</span>常用工具
        </h2>
        <div className="aboutTools">
          {stack.map((tool) => (
            <span key={tool}>{tool}</span>
          ))}
        </div>
      </section>
      <section className="aboutSection">
        <h2>
          <span>03</span>一点想法
        </h2>
        <div>
          <p>我希望自己写的软件，让第一次用它的人容易上手，也让下一位读代码的人少走点弯路。</p>
          {enableGuestbook && (
            <Button
              type="text"
              rootClassName="uiAction"
              className="journalAction"
              onClick={() => onNavigate({ name: 'guestbook' })}
            >
              {island ? '去邮局留言' : '前往留言板'} <ArrowRightOutlined />
            </Button>
          )}
        </div>
      </section>
    </main>
  )
}
