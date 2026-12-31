import { AutoComplete, Button, Checkbox, Form, Input, Switch } from 'antd'
import { useEffect, useState } from 'react'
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
    contextTokens: config.contextTokens ?? 0,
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
    contextTokens: 0,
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
    if (
      input.contextTokens &&
      (!Number.isInteger(input.contextTokens) ||
        input.contextTokens < 4096 ||
        input.contextTokens > 16777216)
    )
      return setError('上下文容量请输入 4096 到 16777216 之间的整数，或留空使用自动模式。')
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
        <Button
          type="text"
          rootClassName="uiAction"
          aria-pressed={!editing}
          onClick={() => setEditing(false)}
        >
          <ApiOutlined aria-hidden />
          模型服务
        </Button>
        <Button
          type="text"
          rootClassName="uiAction"
          aria-pressed={editing}
          onClick={() => setEditing(true)}
        >
          <EditOutlined aria-hidden />
          角色与提示词
        </Button>
      </div>
      <div hidden={editing} className="ai-layout">
        <Form
          className="ai-form"
          autoComplete="off"
          onFinish={() => {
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
          <Input
            variant="borderless"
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
            <Input
              variant="borderless"
              id="ai-key"
              disabled={!!busy || form.clearKey}
              type={visible ? 'text' : 'password'}
              autoComplete="new-password"
              placeholder={current.hasKey ? '留空保留原密钥' : '按服务要求填写，可留空'}
              value={form.apiKey}
              onChange={(e) => change({ apiKey: e.target.value })}
            />
            <Button
              type="text"
              rootClassName="uiAction"
              disabled={!!busy || form.clearKey}
              aria-label={visible ? '隐藏密钥' : '显示新密钥'}
              onClick={() => setVisible(!visible)}
            >
              {visible ? <EyeInvisibleOutlined /> : <EyeOutlined />}
            </Button>
          </div>
          {current.hasKey ? (
            <Checkbox
              className="ai-clear"
              checked={form.clearKey}
              disabled={!!busy}
              onChange={(e) => change({ clearKey: e.target.checked, apiKey: '' })}
            >
              {' '}
              清除已保存的密钥
            </Checkbox>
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
            <Button
              type="text"
              rootClassName="uiAction"
              disabled={!!busy}
              onClick={() => run('models')}
            >
              {busy === 'models' ? (
                <LoadingOutlined aria-hidden />
              ) : (
                <CloudDownloadOutlined aria-hidden />
              )}
              获取模型
            </Button>
          </div>
          <small>获取列表和测试连接使用当前输入，保存后才会生效。</small>
          <label htmlFor="ai-context">上下文容量（tokens）</label>
          <Input
            variant="borderless"
            id="ai-context"
            aria-describedby="ai-context-help"
            type="number"
            min={4096}
            max={16777216}
            step={1}
            inputMode="numeric"
            placeholder="自动跟随模型"
            disabled={!!busy}
            value={form.contextTokens || ''}
            onChange={(e) => change({ contextTokens: Number(e.target.value) })}
          />
          <small id="ai-context-help">
            留空自动跟随模型。手动填写总容量，例如 1M 填 1000000。系统预留 2000 个 token
            用于回复，按估算剩余空间保留最近的完整问答。
          </small>
          <div className="ai-result" role={error ? 'alert' : 'status'}>
            {error ||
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
              disabled={!!busy}
              onClick={() => run('test')}
            >
              {busy === 'test' ? (
                <LoadingOutlined aria-hidden />
              ) : (
                <ThunderboltOutlined aria-hidden />
              )}
              测试连接
            </Button>
            <Button
              type="text"
              rootClassName="uiAction"
              htmlType="submit"
              className="ai-save"
              disabled={!!busy || !dirty}
            >
              {busy === 'save' ? <LoadingOutlined aria-hidden /> : null}保存配置
            </Button>
          </footer>
        </Form>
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
            <dt>上下文容量</dt>
            <dd>
              {current.contextTokens
                ? current.contextTokens.toLocaleString('zh-CN') + ' tokens'
                : '自动跟随模型'}
            </dd>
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
