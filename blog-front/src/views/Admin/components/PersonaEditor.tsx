import { Button, Form, Input } from 'antd'
import { useEffect, useState } from 'react'
import { CheckCircleOutlined, LoadingOutlined, UndoOutlined } from '@ant-design/icons'
import {
  errorMessage,
  getPersonas,
  savePersona,
  type AssistantMode,
  type Persona,
  type PersonaSettings,
} from '../../../api/ai'
import Mascot from '../../../components/Assistant/Mascot'

function same(a: Persona, b: Persona) {
  return a.role === b.role && a.prompt === b.prompt
}

function PersonaCard({
  mode,
  initial,
  defaults,
}: {
  mode: AssistantMode
  initial: Persona
  defaults: Persona
}) {
  const island = mode === 'island'
  const name = island ? '灯塔船长' : '纸仔'
  const [saved, setSaved] = useState(initial)
  const [draft, setDraft] = useState(initial)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const roleLength = Array.from(draft.role).length
  const promptLength = Array.from(draft.prompt).length
  const dirty = !same(saved, draft)
  const invalid =
    !draft.role.trim() || roleLength > 120
      ? '角色设定需填写 1 至 120 个字符'
      : !draft.prompt.trim() || promptLength > 4000
        ? '提示词需填写 1 至 4000 个字符'
        : ''

  function change(next: Persona) {
    setDraft(next)
    setError('')
    setNotice('')
  }
  async function save() {
    if (invalid || busy || !dirty) return
    setBusy(true)
    setError('')
    try {
      const { data } = await savePersona(mode, draft)
      if (data.code !== 200) throw new Error(data.message)
      setDraft(data.data)
      setSaved(data.data)
      setNotice(name + '的设定已保存')
    } catch (e) {
      setError(errorMessage(e))
    } finally {
      setBusy(false)
    }
  }
  return (
    <Form
      className="ai-form ai-persona"
      aria-label={name}
      onFinish={() => {
        void save()
      }}
    >
      <header>
        <div className="ai-identity">
          <Mascot island={island} />
          <div>
            <h3>{name}</h3>
            <small>{island ? '海岛模式' : '经典模式'}</small>
          </div>
        </div>
        <span className="ai-persona-status" data-dirty={dirty}>
          {dirty ? '未保存' : same(saved, defaults) ? '默认' : '自定义'}
        </span>
      </header>
      <label htmlFor={mode + '-role'}>
        角色设定<span aria-hidden>{roleLength} / 120</span>
      </label>
      <Input
        variant="borderless"
        id={mode + '-role'}
        value={draft.role}
        disabled={busy}
        placeholder="用一句话描述助手的身份和专长"
        onChange={(e) => change({ ...draft, role: e.target.value })}
      />
      <label htmlFor={mode + '-prompt'}>
        自定义提示词<span aria-hidden>{promptLength} / 4000</span>
      </label>
      <Input.TextArea
        variant="borderless"
        id={mode + '-prompt'}
        value={draft.prompt}
        disabled={busy}
        placeholder="描述回答的语气、顺序、长度和注意事项…"
        onChange={(e) => change({ ...draft, prompt: e.target.value })}
      />
      <div className="ai-result" role={invalid || error ? 'alert' : 'status'}>
        {invalid ||
          error ||
          (notice && (
            <>
              <CheckCircleOutlined /> {notice}
            </>
          ))}
      </div>
      <footer>
        <Button
          type="text"
          rootClassName="uiAction"
          disabled={busy || same(draft, defaults)}
          onClick={() => {
            change(defaults)
            if (!same(saved, defaults)) setNotice('已填入默认设定，保存后生效')
          }}
        >
          <UndoOutlined aria-hidden />
          恢复默认
        </Button>
        <Button
          type="text"
          rootClassName="uiAction"
          className="ai-save"
          htmlType="submit"
          disabled={busy || !dirty || !!invalid}
        >
          {busy && <LoadingOutlined aria-hidden />}保存设置
        </Button>
      </footer>
    </Form>
  )
}

export default function PersonaEditor({ enabled }: { enabled: boolean }) {
  const [settings, setSettings] = useState<PersonaSettings>()
  const [retry, setRetry] = useState(0)
  const [error, setError] = useState('')
  useEffect(() => {
    let live = true
    void getPersonas()
      .then(({ data }) => {
        if (!live) return
        if (data.code !== 200) throw new Error(data.message)
        setSettings(data.data)
      })
      .catch((err) => {
        if (live) setError(errorMessage(err))
      })
    return () => {
      live = false
    }
  }, [retry])
  if (error)
    return (
      <div role="alert">
        {error}
        <Button
          type="text"
          rootClassName="uiAction"
          onClick={() => {
            setError('')
            setRetry(retry + 1)
          }}
        >
          重试
        </Button>
      </div>
    )
  if (!settings) return <LoadingOutlined aria-label="正在读取角色设定" />
  return (
    <>
      <p>
        {enabled ? '保存后，下次 AI 回答将使用新设定。' : 'AI 问答尚未启用，可以先保存设定。'}
        角色和提示词会发送给模型服务，请勿填写密钥或隐私信息。
      </p>
      <div className="ai-layout ai-personas">
        {(['classic', 'island'] as const).map((mode) => (
          <PersonaCard
            key={mode}
            mode={mode}
            initial={settings.personas[mode]}
            defaults={settings.defaults[mode]}
          />
        ))}
      </div>
    </>
  )
}
