import { Button, Input, Upload } from 'antd'
import { useEffect, useRef, useState } from 'react'
import { UploadOutlined } from '@ant-design/icons'
import { message } from '../../components/Message/MessageProvider'
import { updateUserInfo } from '../../api/user'
import { useUserStore } from '../../stores/userStore'
import { useSettingsStore } from '../../stores/settingsStore'
import type { User } from '../../types/api'
import './user-profile-edit.css'

const avatars = [
  ['月牙睡猫', '/starlit-180.png'],
  ['灯塔', '/assets/landmarks/about.webp'],
  ['书店', '/assets/landmarks/notes.webp'],
  ['车库', '/assets/landmarks/work.webp'],
  ['邮局', '/assets/landmarks/guestbook.webp'],
]
const contacts = {
  github: 'GitHub',
  twitter: 'Twitter',
  bilibili: '哔哩哔哩',
  douyin: '抖音',
  email: '邮箱',
}
const prompts = {
  github: 'https://github.com/...',
  twitter: 'https://twitter.com/...',
  bilibili: 'https://space.bilibili.com/...',
  douyin: 'https://v.douyin.com/...',
  email: '请输入联系邮箱',
}
type Profile = Pick<User, 'name' | 'avatar' | 'bio' | 'socials'>

function validateName(name: string) {
  if (name.length < 2 || name.length > 20) return '昵称长度需要在 2 到 20 个字符之间'
  if (!/^[\u4e00-\u9fa5a-zA-Z0-9_]+$/.test(name)) return '昵称只能包含中文、英文、数字和下划线'
}

export default function UserProfileEdit() {
  const user = useUserStore((s) => s.userInfo)
  const enableUserEdit = useSettingsStore((s) => s.enableUserEdit)
  const showContacts = user?.roles?.includes('admin') || enableUserEdit
  const [profile, setProfile] = useState<Profile>(() => ({
    name: user?.name || '',
    avatar: user?.avatar || '',
    bio: user?.bio || '',
    socials: user?.socials || {},
  }))
  const [status, setStatus] = useState('')
  const [version, setVersion] = useState(0)
  const saving = useRef(Promise.resolve())
  const dirty = useRef(false)
  const error = validateName(profile.name)
  const account = user?.id
  const change = (data: Partial<Profile>) => {
    dirty.current = true
    setProfile((prev) => ({ ...prev, ...data }))
    setStatus('等待保存')
  }
  useEffect(() => {
    if (!dirty.current || error || !account) return
    let active = true
    const timer = window.setTimeout(() => {
      setStatus('保存中…')
      // Synchronize rapid edits so an older response cannot overwrite a newer edit.
      saving.current = saving.current.then(async () => {
        if (useUserStore.getState().userInfo?.id !== account) return
        try {
          const { data } = await updateUserInfo(profile)
          if (data.code !== 200) throw new Error(data.message)
          const { token, userInfo, login } = useUserStore.getState()
          if (token && userInfo?.id === account) login(token, { ...userInfo, ...profile })
          if (active) {
            dirty.current = false
            setStatus(
              import.meta.env.DEV && import.meta.env.MODE === 'demo' ? '已在本页更新' : '已保存',
            )
          }
        } catch {
          if (active) setStatus('保存失败')
        }
      })
    }, 500)
    return () => {
      active = false
      window.clearTimeout(timer)
    }
  }, [account, profile, error, version])

  const selectFile = (image: File) => {
    if (!['image/jpeg', 'image/png'].includes(image.type))
      return message.error('仅支持 JPG 或 PNG 图片')
    if (image.size > 2 * 1024 * 1024) return message.error('图片大小不能超过 2 MB')
    const reader = new FileReader()
    reader.onload = () => change({ avatar: String(reader.result) })
    reader.onerror = () => message.error('读取图片失败')
    reader.readAsDataURL(image)
  }
  return (
    <div className="profileEditRoot">
      <div>
        <div className="profileLabel">头像</div>
        <div className="profileAvatars">
          {avatars.map(([name, url]) => (
            <Button
              type="text"
              rootClassName="uiAction"
              key={name}
              aria-label={name + '头像'}
              aria-pressed={profile.avatar === url}
              onClick={() => change({ avatar: url })}
            >
              <img alt="" src={url} />
            </Button>
          ))}
          <Upload
            accept="image/png,image/jpeg"
            showUploadList={false}
            beforeUpload={(image) => {
              selectFile(image)
              return Upload.LIST_IGNORE
            }}
          >
            <Button type="text" rootClassName="uiAction" className="journalChip">
              <UploadOutlined />
              上传头像
            </Button>
          </Upload>
        </div>
        <p className="journalSub">支持 JPG 和 PNG，最大 2 MB。</p>
      </div>
      <label>
        <span className="profileLabel">昵称</span>
        <Input
          variant="borderless"
          className="profileField"
          value={profile.name}
          onChange={(e) => change({ name: e.target.value })}
          autoComplete="nickname"
          placeholder="请输入昵称"
          aria-invalid={!!error}
          aria-describedby={error ? 'profileError' : undefined}
        />
        {error && (
          <span id="profileError" className="authFieldError">
            {error}
          </span>
        )}
      </label>
      <label>
        <span className="profileLabel">个人简介</span>
        <Input.TextArea
          variant="borderless"
          className="profileField"
          rows={3}
          value={profile.bio}
          onChange={(e) => change({ bio: e.target.value })}
          placeholder="介绍一下自己..."
        />
      </label>
      {showContacts &&
        (Object.keys(contacts) as (keyof typeof contacts)[]).map((key) => (
          <label key={key}>
            <span className="profileLabel">{contacts[key]}</span>
            <Input
              variant="borderless"
              className="profileField"
              value={profile.socials?.[key] || ''}
              type={key === 'email' ? 'email' : 'url'}
              placeholder={prompts[key]}
              onChange={(e) => change({ socials: { ...profile.socials, [key]: e.target.value } })}
            />
          </label>
        ))}
      <div className="profileStatus" role="status">
        {!error && status}
        {!error && status === '保存失败' && (
          <Button
            type="text"
            rootClassName="uiAction"
            className="journalChip"
            onClick={() => setVersion((n) => n + 1)}
          >
            重试
          </Button>
        )}
      </div>
    </div>
  )
}
