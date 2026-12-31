const beijing = new Intl.DateTimeFormat('zh-CN', {
  timeZone: 'Asia/Shanghai',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
})
export function publishTime(value?: string) {
  if (!value) return ''
  const date = new Date(value)
  if (!Number.isFinite(date.getTime())) return ''
  // Some older records and demo fixtures contain a date only.
  return /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : beijing.format(date).replaceAll('/', '-')
}
