import { useEffect, useState } from 'react'
import { AutoComplete, Switch } from 'antd'
import PersonaEditor from './PersonaEditor'
import {
  ApiOutlined,
  EditOutlined,
  CheckCircleOutlined,
  CloudDownloadOutlined,
  EyeInvisibleOutlined,
  EyeOutlined,
  LoadingOutlined,
  ThunderboltOutlined,
} from '@ant-design/icons'
import {
  errorMessage,
  getAI,
  getModels,
  saveAI,
  testAI,
  type AISettings as Settings,
  type AIForm,
} from '../../../api/ai'
import Mascot from '../../../components/Assistant/Mascot'
import './ai-settings.css'

const demo = import.meta.env.DEV && import.meta.env.MODE === 'demo'
type Action = 'models' | 'test' | 'save'
function formOf(config: Settings): AIForm {
  return {
    url: config.url,
    model: config.model,
    enabled: config.enabled,
    apiKey: '',
    clearKey: false,
  }
}
export default function AISettings({ onSaved }: { onSaved: (enabled: boolean) => void }) {
  const [editing, setEditing] = useState(false)
  const [current, setCurrent] = useState<Settings>()
  const [form, setForm] = useState<AIForm>({
    url: '',
    model: '',
    enabled: false,
    apiKey: '',
    clearKey: false,
  })
  const [models, setModels] = useState<string[]>([])
  const [busy, setBusy] = useState<Action>()
  const [visible, setVisible] = useState(false)
  const [retry, setRetry] = useState(0)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [showModels, setShowModels] = useState(false)

  useEffect(() => {
    let live = true
    void getAI()
      .then(({ data }) => {
        if (!live) return
        if (data.code !== 200) throw new Error(data.message)
        setCurrent(data.data)
        setForm(formOf(data.data))
      })
      .catch((e) => {
        if (live) setError(errorMessage(e))
      })
    return () => {
      live = false
    }
  }, [retry])
  function change(update: Partial<AIForm>) {
    setForm((prev) => ({ ...prev, ...update }))
    setNotice('')
    setError('')
    if ('url' in update || 'apiKey' in update || 'clearKey' in update) setModels([])
  }
  async function run(action: Action) {
    if (busy) return
    setError('')
    setNotice('')
    setShowModels(false)
    const input = {
      ...form,
      url: form.url.trim(),
      model: form.model.trim(),
      apiKey: form.apiKey.trim(),
    }
    if (!input.url) return setError('请填写 API 地址')
    if (action !== 'models' && !input.model) return setError('请填写模型名称，或先获取模型')
    setBusy(action)
    try {
      if (action === 'models') {
        const { data } = await getModels(input)
        if (data.code !== 200) throw new Error(data.message)
        setModels(data.data)
        setNotice('获取到 ' + data.data.length + ' 个模型，请在列表中选择。')
        setShowModels(true)
      } else if (action === 'test') {
        const { data } = await testAI(input)
        if (data.code !== 200) throw new Error(data.message)
        setNotice(
          (demo ? '模拟连接成功' : '连接成功') +
            ' · ' +
            data.data.latencyMs +
            ' ms · ' +
            (data.data.streaming ? '支持流式输出' : '服务仅返回完整回复'),
        )
      } else {
        const { data } = await saveAI(input)
        if (data.code !== 200) throw new Error(data.message)
        setCurrent(data.data)
        setForm(formOf(data.data))
        setVisible(false)
        onSaved(data.data.enabled)
        setNotice(
          data.data.enabled
            ? '已保存，两个助手从下一次提问开始使用新配置。'
            : '已保存，两个助手使用站内检索。',
        )
      }
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setBusy(undefined)
    }
  }
  if (!current)
    return (
      <section className="ai-admin">
        {error ? (
          <div role="alert">
            {error}{' '}
            <button
              onClick={() => {
                setError('')
                setRetry(retry + 1)
              }}
            >
              重试
            </button>
          </div>
        ) : (
          <LoadingOutlined aria-label="正在读取配置" />
        )}
      </section>
    )
  const dirty = JSON.stringify(form) !== JSON.stringify(formOf(current))
  return (
    <section className="ai-admin">
      <h2>AI 配置</h2>
      <p>纸仔和灯塔船长共用一个模型服务，可以分别设置角色和提示词。</p>
      {demo && <p className="ai-demo">演示模式仅模拟对话，刷新后配置会还原。请勿填写真实密钥。</p>}
      <div className="ai-sections" role="group" aria-label="配置内容">
        <button type="button" aria-pressed={!editing} onClick={() => setEditing(false)}>
          <ApiOutlined aria-hidden />
          模型服务
        </button>
        <button type="button" aria-pressed={editing} onClick={() => setEditing(true)}>
          <EditOutlined aria-hidden />
          角色与提示词
        </button>
      </div>
      <div hidden={editing} className="ai-layout">
        <form
          className="ai-form"
          autoComplete="off"
          onSubmit={(e) => {
            e.preventDefault()
            void run('save')
          }}
        >
          <header>
            <div>
              <h3>
                <ApiOutlined /> 模型服务
              </h3>
              <small>关闭后仍可查找文章和浏览岛屿。</small>
            </div>
            <Switch
              aria-label="启用 AI 问答"
              disabled={!!busy}
              checked={form.enabled}
              onChange={(enabled) => change({ enabled })}
            />
          </header>
          <label htmlFor="ai-url">API 地址</label>
          <input
            id="ai-url"
            disabled={!!busy}
            type="url"
            placeholder="https://api.example.com/v1"
            value={form.url}
            onChange={(e) => change({ url: e.target.value })}
          />
          <small>支持服务地址、版本路径或完整的 /chat/completions 地址。</small>
          <label htmlFor="ai-key">
            API Key{' '}
            {current.hasKey && (
              <em>{form.clearKey ? '保存后清除' : form.apiKey ? '保存后替换' : '已设置'}</em>
            )}
          </label>
          <div className="ai-key">
            <input
              id="ai-key"
              disabled={!!busy || form.clearKey}
              type={visible ? 'text' : 'password'}
              autoComplete="new-password"
              placeholder={current.hasKey ? '留空保留原密钥' : '按服务要求填写，可留空'}
              value={form.apiKey}
              onChange={(e) => change({ apiKey: e.target.value })}
            />
            <button
              disabled={!!busy || form.clearKey}
              type="button"
              aria-label={visible ? '隐藏密钥' : '显示新密钥'}
              onClick={() => setVisible(!visible)}
            >
              {visible ? <EyeInvisibleOutlined /> : <EyeOutlined />}
            </button>
          </div>
          {current.hasKey ? (
            <label className="ai-clear">
              <input
                type="checkbox"
                checked={form.clearKey}
                disabled={!!busy}
                onChange={(e) => change({ clearKey: e.target.checked, apiKey: '' })}
              />{' '}
              清除已保存的密钥
            </label>
          ) : (
            <small>密钥由服务端加密保存，管理页面不回显。</small>
          )}
          <label htmlFor="ai-model">模型</label>
          <div className="ai-model">
            <AutoComplete
              id="ai-model"
              value={form.model}
              disabled={!!busy}
              placeholder="输入或选择模型"
              options={models.map((value) => ({ value }))}
              open={showModels && !!models.length && !busy}
              onOpenChange={setShowModels}
              onChange={(model) => change({ model })}
              onSelect={() => setShowModels(false)}
              allowClear
            />
            <button type="button" disabled={!!busy} onClick={() => run('models')}>
              {busy === 'models' ? (
                <LoadingOutlined aria-hidden />
              ) : (
                <CloudDownloadOutlined aria-hidden />
              )}
              获取模型
            </button>
          </div>
          <small>获取列表和测试连接使用当前输入，保存后才会生效。</small>
          <div className="ai-result" role={error ? 'alert' : 'status'}>
            {error ||
              (notice && (
                <>
                  <CheckCircleOutlined /> {notice}
                </>
              ))}
          </div>
          <footer>
            <button type="button" disabled={!!busy} onClick={() => run('test')}>
              {busy === 'test' ? (
                <LoadingOutlined aria-hidden />
              ) : (
                <ThunderboltOutlined aria-hidden />
              )}
              测试连接
            </button>
            <button type="submit" className="ai-save" disabled={!!busy || !dirty}>
              {busy === 'save' ? <LoadingOutlined aria-hidden /> : null}保存配置
            </button>
          </footer>
        </form>
        <aside>
          <h3>当前生效</h3>
          {[false, true].map((island) => (
            <div className="ai-identity" key={String(island)}>
              <Mascot island={island} />
              <div>
                <b>{island ? '灯塔船长' : '纸仔'}</b>
                <small>{island ? '海岛模式' : '经典模式'}</small>
              </div>
            </div>
          ))}
          <dl>
            <dt>问答方式</dt>
            <dd>{current.enabled ? 'AI 问答' : '站内检索'}</dd>
            <dt>模型</dt>
            <dd>{current.model || '未配置'}</dd>
            <dt>配置来源</dt>
            <dd>{current.fromEnv ? '环境变量' : current.url ? '管理后台' : '默认设置'}</dd>
          </dl>
          <small>
            {dirty ? '有未保存的修改，当前配置仍在使用。' : '模型不可用时会自动切换到站内检索。'}
          </small>
        </aside>
      </div>
      <div hidden={!editing}>
        <PersonaEditor enabled={current.enabled} />
      </div>
    </section>
  )
}
