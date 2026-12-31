import { AutoComplete, Button, Checkbox, DatePicker, Form, Input, Select } from 'antd'
import dayjs from 'dayjs'
import { useCallback, useEffect, useRef, useState } from 'react'
import { isAxiosError } from 'axios'
import { PlusOutlined, ReloadOutlined } from '@ant-design/icons'
import {
  decorations,
  deleteHoliday,
  getHolidays,
  saveHoliday,
  type Decoration,
  type Holiday,
} from '../../../api/island'
import { DeskDialog, LoadingState } from './WorkspaceUI'
import './holiday-manager.css'

const newHoliday = (): Holiday => ({
  id: '',
  name: '',
  decoration: 'spring',
  startLocal: '',
  startsAt: '',
  timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Shanghai',
  durationMinutes: 1440,
  enabled: true,
  priority: 0,
})
const errorText = (error: unknown) =>
  isAxiosError(error)
    ? error.response?.data?.message || '请求失败，请稍后重试'
    : error instanceof Error
      ? error.message
      : '操作失败'
export default function HolidayManager() {
  const [items, setItems] = useState<Holiday[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [editing, setEditing] = useState<Holiday>()
  const [removing, setRemoving] = useState<Holiday>()
  const [busy, setBusy] = useState(false)
  const lock = useRef(false)
  const [formError, setFormError] = useState('')
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [])
  const refresh = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      setItems(await getHolidays())
    } catch (e) {
      setError(errorText(e))
    } finally {
      setLoading(false)
    }
  }, [])
  useEffect(() => {
    void refresh()
  }, [refresh])
  const close = () => {
    if (!lock.current) {
      setEditing(undefined)
      setRemoving(undefined)
      setFormError('')
    }
  }
  const save = async () => {
    if (!editing || lock.current) return
    lock.current = true
    setBusy(true)
    setFormError('')
    try {
      const saved = await saveHoliday(editing)
      setItems((old) => [...old.filter((h) => h.id !== saved.id), saved])
      setEditing(undefined)
      setNotice('节日已保存，海岛将在 30 秒内同步排期。')
    } catch (e) {
      setFormError(errorText(e))
    } finally {
      lock.current = false
      setBusy(false)
    }
  }
  const remove = async () => {
    if (!removing || lock.current) return
    lock.current = true
    setBusy(true)
    setFormError('')
    try {
      await deleteHoliday(removing.id)
      setItems((old) => old.filter((h) => h.id !== removing.id))
      setRemoving(undefined)
      setNotice('节日已删除。')
    } catch (e) {
      setFormError(errorText(e))
    } finally {
      lock.current = false
      setBusy(false)
    }
  }
  const change = <K extends keyof Holiday>(key: K, value: Holiday[K]) =>
    setEditing((old) => (old ? { ...old, [key]: value } : old))
  const status = (h: Holiday) =>
    !h.enabled
      ? '已停用'
      : now < Date.parse(h.startsAt)
        ? '未开始'
        : now < Date.parse(h.startsAt) + h.durationMinutes * 60000
          ? '生效中'
          : '已结束'
  return (
    <section className="desk holidayDesk">
      <header className="deskHeading">
        <div>
          <h2>节日管理</h2>
          <p>为小岛安排值得庆祝的时刻。</p>
        </div>
        <Button
          type="text"
          rootClassName="uiAction"
          className="deskPrimary"
          onClick={() => {
            setFormError('')
            setEditing(newHoliday())
          }}
        >
          <PlusOutlined />
          新建节日
        </Button>
      </header>
      <div className="deskPanel holidayIntro">
        <strong>按指定时区准时开场，持续时间结束后自动撤下</strong>
        <p>
          多个节日重叠时，优先级较高的装饰生效；同级选择较晚开始的场景。春节日期与生日请按实际年份安排。
        </p>
        <Button type="text" rootClassName="uiAction" onClick={refresh} disabled={loading}>
          <ReloadOutlined /> 刷新列表
        </Button>
      </div>
      {notice && (
        <p className="holidayNotice" role="status">
          {notice}
        </p>
      )}
      {loading || error ? (
        <LoadingState error={error} retry={refresh} />
      ) : items.length === 0 ? (
        <div className="deskEmpty">还没有节日，新增一场烟花、圣诞装饰或生日庆祝吧。</div>
      ) : (
        <div className="holidayList">
          {[...items]
            .sort(
              (a, b) => b.priority - a.priority || Date.parse(b.startsAt) - Date.parse(a.startsAt),
            )
            .map((h) => (
              <article className="deskPanel holidayCard" key={h.id}>
                <div>
                  <span className="holidayState">{status(h)}</span>
                  <h3>{h.name}</h3>
                  <p>
                    {decorations[h.decoration]} · 优先级 {h.priority}
                  </p>
                </div>
                <dl>
                  <div>
                    <dt>开始</dt>
                    <dd>
                      {h.startLocal.replace('T', ' ')} <small>{h.timeZone}</small>
                    </dd>
                  </div>
                  <div>
                    <dt>持续</dt>
                    <dd>
                      {h.durationMinutes} 分钟（{(h.durationMinutes / 60).toFixed(1)} 小时）
                    </dd>
                  </div>
                  <div>
                    <dt>结束</dt>
                    <dd>
                      {new Intl.DateTimeFormat('zh-CN', {
                        timeZone: h.timeZone,
                        dateStyle: 'medium',
                        timeStyle: 'short',
                      }).format(Date.parse(h.startsAt) + h.durationMinutes * 60000)}
                    </dd>
                  </div>
                </dl>
                <div className="holidayActions">
                  <Button
                    type="text"
                    rootClassName="uiAction"
                    onClick={() => {
                      setFormError('')
                      setEditing({ ...h })
                    }}
                  >
                    编辑
                  </Button>
                  <Button
                    type="text"
                    rootClassName="uiAction"
                    onClick={() => {
                      setFormError('')
                      setRemoving(h)
                    }}
                  >
                    删除
                  </Button>
                </div>
              </article>
            ))}
        </div>
      )}
      {editing && (
        <DeskDialog title={editing.id ? '编辑节日' : '新建节日'} close={close}>
          <Form onFinish={save} className="holidayForm">
            <label>
              节日名称
              <Input
                variant="borderless"
                autoFocus
                required
                maxLength={80}
                value={editing.name}
                onChange={(e) => change('name', e.target.value)}
                placeholder="例如：2027 年春节"
              />
            </label>
            <label>
              场景装饰
              <Select
                className="uiSelect"
                aria-label="装饰样式"
                value={editing.decoration}
                onChange={(value: string) => change('decoration', value as Decoration)}
                options={[
                  ...Object.entries(decorations).map(([value, label]) => ({ value, label })),
                ]}
              />
            </label>
            <label>
              开始时间
              <DatePicker
                classNames={{ popup: { root: 'holidayPicker' } }}
                showTime={{ format: 'HH:mm' }}
                format="YYYY-MM-DD HH:mm"
                allowClear={false}
                aria-label="开始时间"
                required
                minDate={dayjs('2000-01-01T00:00')}
                maxDate={dayjs('2100-12-31T23:59')}
                value={editing.startLocal ? dayjs(editing.startLocal) : null}
                onChange={(date) => change('startLocal', date?.format('YYYY-MM-DDTHH:mm') ?? '')}
              />
            </label>
            <label>
              排期时区
              <AutoComplete
                aria-label="排期时区"
                value={editing.timeZone}
                onChange={(zone) => change('timeZone', zone)}
                options={[
                  'Asia/Shanghai',
                  'Asia/Tokyo',
                  'Europe/London',
                  'America/New_York',
                  'UTC',
                ].map((value) => ({ value }))}
              >
                <Input required maxLength={64} placeholder="Asia/Shanghai" />
              </AutoComplete>
              <small>上述开始时间按此时区解释，所有访客在同一时刻看到装饰。</small>
            </label>

            <div className="holidayFields">
              <label>
                持续时间（分钟）
                <Input
                  variant="borderless"
                  type="number"
                  required
                  min={1}
                  max={527040}
                  step={1}
                  value={editing.durationMinutes}
                  onChange={(e) => change('durationMinutes', e.target.valueAsNumber)}
                />
                <small>1440 分钟 = 1 天</small>
              </label>
              <label>
                优先级
                <Input
                  variant="borderless"
                  type="number"
                  required
                  min={0}
                  max={100}
                  step={1}
                  value={editing.priority}
                  onChange={(e) => change('priority', e.target.valueAsNumber)}
                />
              </label>
            </div>
            <Checkbox
              className="holidayEnabled"
              checked={editing.enabled}
              onChange={(e) => change('enabled', e.target.checked)}
            >
              启用这个节日
            </Checkbox>
            {formError && <p role="alert">{formError}</p>}
            <footer>
              <Button type="text" rootClassName="uiAction" disabled={busy} onClick={close}>
                取消
              </Button>
              <Button
                type="text"
                rootClassName="uiAction"
                htmlType="submit"
                className="deskPrimary"
                disabled={busy}
              >
                {busy ? '保存中…' : '保存节日'}
              </Button>
            </footer>
          </Form>
        </DeskDialog>
      )}
      {removing && (
        <DeskDialog title="删除节日" close={close}>
          <div className="holidayForm">
            <p>确定删除「{removing.name}」及其排期？海岛会在同步后撤下对应装饰。</p>
            {formError && <p role="alert">{formError}</p>}
            <footer>
              <Button type="text" rootClassName="uiAction" onClick={close} disabled={busy}>
                取消
              </Button>
              <Button
                type="text"
                rootClassName="uiAction"
                className="deskPrimary"
                onClick={remove}
                disabled={busy}
              >
                {busy ? '删除中…' : '确认删除'}
              </Button>
            </footer>
          </div>
        </DeskDialog>
      )}
    </section>
  )
}
