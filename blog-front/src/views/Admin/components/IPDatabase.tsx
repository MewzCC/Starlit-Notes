import { useEffect, useRef, useState } from 'react'
import { Button, Switch, Select } from 'antd'
import { DatabaseOutlined, SyncOutlined } from '@ant-design/icons'
import { readIPStatus, saveIPPlan, updateIP, type IPStatus, type IPPlan } from '../../../api/ipdb'
import './ip-database.css'

const labels: Record<string, string> = {
  'country.mmdb': '国家与地区',
  'GeoLite2-ASN.mmdb': '网络与机构',
  'ip2region_v4.xdb': 'IPv4 省市',
  'ip2region_v6.xdb': 'IPv6 省市',
}
const hours = Array.from({ length: 24 }, (_, hour) => ({
  value: hour,
  label: String(hour).padStart(2, '0') + ':00',
}))
const demo = import.meta.env.DEV && import.meta.env.MODE === 'demo'
function date(value: string) {
  return new Date(value).toLocaleString('zh-CN', {
    timeZone: 'Asia/Shanghai',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  })
}
export default function IPDatabase() {
  const [data, setData] = useState<IPStatus>()
  const [draft, setDraft] = useState<IPPlan>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(false)
  const [reload, setReload] = useState(0)
  const token = useRef(0)
  useEffect(() => {
    const controller = new AbortController()
    let timeout: number
    async function refresh() {
      const id = ++token.current
      try {
        const value = await readIPStatus(controller.signal)
        if (controller.signal.aborted || token.current !== id) return
        setData(value)
        setError(false)
        timeout = window.setTimeout(refresh, value.running ? 2000 : 60000)
      } catch {
        if (controller.signal.aborted || token.current !== id) return
        setError(true)
        timeout = window.setTimeout(refresh, 10000)
      }
    }
    void refresh()
    return () => {
      controller.abort()
      window.clearTimeout(timeout)
    }
  }, [reload])
  async function action(plan?: IPPlan) {
    ++token.current
    setBusy(true)
    try {
      const value = plan ? await saveIPPlan(plan) : await updateIP()
      setData(value)
      if (plan) setDraft(undefined)
    } catch {
      /* API errors are displayed by the request interceptor. */
    } finally {
      setBusy(false)
      setReload((x) => x + 1)
    }
  }
  const plan = draft || data?.plan
  const locked = busy || data?.running
  return (
    <section className="ipDatabase" aria-labelledby="ipdbHeading">
      <header>
        <div>
          <h3 id="ipdbHeading">
            <DatabaseOutlined /> IP 库管理
          </h3>
          <p>{demo ? '演示数据 · ' : ''}用于日志中的出口位置和所属网络估算，时间均为北京时间。</p>
        </div>
        <Button
          icon={<SyncOutlined spin={data?.running} />}
          disabled={!data || locked || error}
          onClick={() => void action()}
        >
          {data?.running ? '更新中…' : '立即更新'}
        </Button>
      </header>
      {error && (
        <p role="alert">
          状态加载失败{' '}
          <Button type="link" onClick={() => setReload((v) => v + 1)}>
            重试
          </Button>
        </p>
      )}
      {!data && !error && <p role="status">正在读取 IP 库版本…</p>}
      {data && plan && (
        <>
          <div className="ipVersions">
            {data.versions.map((v) => (
              <div key={v.name}>
                <strong>{labels[v.name] || v.name}</strong>
                <small>{v.name}</small>
                <span title={v.digest}>
                  {v.built ? (
                    <>
                      版本 {date(v.built).slice(0, 10)} <code>{v.digest.slice(0, 8)}</code>
                    </>
                  ) : (
                    '未加载'
                  )}
                </span>
              </div>
            ))}
          </div>
          <div className="ipTimes">
            <span>
              最后更新{' '}
              <b>
                {data.updated
                  ? date(data.updated)
                  : data.versions.some((v) => v.built)
                    ? '内置版本，尚未更新'
                    : '尚未更新'}
              </b>
            </span>
            <span>
              最近检查 <b>{data.checked ? date(data.checked) : '尚未检查'}</b>
            </span>
            {data.next && (
              <span>
                下次执行 <b>{date(data.next)}</b>
              </span>
            )}
          </div>
          <p role="status" data-error={data.failed}>
            {data.running
              ? '正在下载并校验四个文件，可以离开此页面。'
              : data.message || '仅在全部文件校验通过后切换版本，更新期间可照常查询。'}
          </p>
          <div className="ipSchedule">
            <label>
              <Switch
                aria-label="定时自动更新"
                disabled={locked}
                checked={plan.enabled}
                onChange={(enabled) => setDraft({ ...plan, enabled })}
              />
              定时自动更新
            </label>
            {plan.enabled && (
              <>
                <Select
                  aria-label="更新周期"
                  disabled={locked}
                  value={plan.weekly ? 'weekly' : 'daily'}
                  options={[
                    { value: 'daily', label: '每天' },
                    { value: 'weekly', label: '每周一' },
                  ]}
                  onChange={(value) => setDraft({ ...plan, weekly: value === 'weekly' })}
                />
                <Select
                  aria-label="执行时间"
                  disabled={locked}
                  value={plan.hour}
                  options={hours}
                  onChange={(hour) => setDraft({ ...plan, hour })}
                />
              </>
            )}
            <Button
              type="primary"
              disabled={!draft || locked || error}
              onClick={() => void action(plan)}
            >
              保存计划
            </Button>
          </div>
        </>
      )}
    </section>
  )
}
