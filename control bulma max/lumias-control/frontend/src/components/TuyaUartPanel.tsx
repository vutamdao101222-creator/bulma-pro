import { Cable, Lightbulb, Lock, Power, RefreshCw } from 'lucide-react'
import { useEffect, useState } from 'react'
import { connectUart, disconnectUart, getUartConfig, getUartPorts, getUartStatus, writeUartProperty } from '../services/api'
import type { UartConfig, UartPort } from '../types'

const asBool = (value: unknown) => value === true
const asText = (value: unknown) => value === undefined || value === null ? '—' : String(value)

export function TuyaUartPanel() {
  const [ports, setPorts] = useState<UartPort[]>([])
  const [port, setPort] = useState('')
  const [config, setConfig] = useState<UartConfig>({ configured: false, port: null, baudrate: 9600, timeout: 2 })
  const [state, setState] = useState<Record<string, unknown>>({})
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  async function refreshPorts() {
    try {
      const response = await getUartPorts()
      setPorts(response.data)
      if (!port && response.data[0]) setPort(response.data[0].device)
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Không đọc được danh sách COM')
    }
  }

  async function refreshConfig() {
    try {
      const response = await getUartConfig()
      setConfig(response.data)
      if (response.data.state) setState(response.data.state)
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Không đọc được cấu hình UART')
    }
  }

  useEffect(() => { void refreshPorts(); void refreshConfig() }, [])

  async function handleConnect() {
    if (!port) return
    setBusy(true); setError(null); setMessage(null)
    try {
      const response = await connectUart(port)
      if (!response.success) throw new Error(response.error ?? 'Không mở được cổng COM')
      setConfig(response.data)
      const status = await getUartStatus()
      if (!status.success) throw new Error(status.error ?? 'MCU chưa trả trạng thái')
      setState(status.data.state ?? {})
      setMessage(`Đã kết nối Bulma Max qua ${port}`)
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Kết nối UART thất bại')
    } finally { setBusy(false) }
  }

  async function handleRead() {
    setBusy(true); setError(null)
    try {
      const response = await getUartStatus()
      if (!response.success) throw new Error(response.error ?? 'MCU chưa trả trạng thái')
      setState(response.data.state ?? {})
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Không đọc được trạng thái UART')
    } finally { setBusy(false) }
  }

  async function handleProperty(name: string, value: unknown) {
    setBusy(true); setError(null); setMessage(null)
    try {
      const response = await writeUartProperty(name, value)
      if (!response.success) throw new Error(response.error ?? 'Bulma Max từ chối lệnh')
      setState(response.data.state ?? {})
      setMessage(`Đã gửi lệnh ${name}; MCU đã xác minh`)
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Gửi lệnh UART thất bại')
    } finally { setBusy(false) }
  }

  async function handleDisconnect() {
    setBusy(true)
    try {
      const response = await disconnectUart()
      setConfig(response.data); setState({}); setMessage('Đã ngắt cấu hình UART')
    } finally { setBusy(false) }
  }

  const disabled = busy || !config.configured
  return (
    <section className="mt-10 rounded-2xl border border-amber-200 bg-white p-6 shadow-panel">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-2"><Cable className="text-amber-600" size={21} /><h2 className="text-lg font-bold">Điều khiển Tuya UART</h2></div>
          <p className="mt-1 max-w-3xl text-sm text-slate-500">Đường trực tiếp theo SDK MCU: USB-TTL 3.3V vào UART của MCU, 9600-8-N-1. Không cần Xiaomi Cloud hay token LAN.</p>
        </div>
        <button type="button" onClick={() => { void refreshPorts(); void handleRead() }} disabled={busy} className="inline-flex items-center gap-2 rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 hover:border-amber-500 hover:text-amber-700 disabled:opacity-50"><RefreshCw size={15} />Đọc lại</button>
      </div>

      <div className="mt-5 flex flex-wrap items-end gap-3">
        <label className="min-w-64 text-xs font-semibold text-slate-600">Cổng COM
          <select value={port} onChange={(event) => setPort(event.target.value)} className="mt-2 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-normal outline-none focus:border-amber-500"><option value="">Chọn cổng COM</option>{ports.map((item) => <option key={item.device} value={item.device}>{item.device} · {item.description}</option>)}</select>
        </label>
        <button type="button" onClick={() => void handleConnect()} disabled={busy || !port} className="rounded-lg bg-amber-600 px-4 py-2 text-sm font-semibold text-white hover:bg-amber-700 disabled:opacity-50">Kết nối UART</button>
        <button type="button" onClick={() => void handleDisconnect()} disabled={busy || !config.configured} className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-600 hover:border-slate-500 disabled:opacity-50">Ngắt</button>
        <span className={`rounded-full px-3 py-2 text-xs font-semibold ${config.configured ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'}`}>{config.configured ? `Đã chọn ${config.port}` : 'Chưa kết nối'}</span>
      </div>

      {error && <p className="mt-4 rounded-xl bg-rose-50 p-4 text-sm text-rose-800">{error}</p>}
      {message && <p className="mt-4 rounded-xl bg-emerald-50 p-4 text-sm text-emerald-800">{message}</p>}
      <p className="mt-4 rounded-xl bg-amber-50 p-4 text-xs leading-5 text-amber-900">Cảnh báo phần cứng: TX và RX phải đấu chéo, GND chung, mức TTL 3.3V. Không cấp nguồn 5V vào chân UART.</p>

      <div className="mt-5 grid gap-3 sm:grid-cols-4">
        <div className="rounded-xl bg-mist p-4"><p className="text-xs uppercase tracking-wide text-slate-500">Nguồn</p><p className="mt-2 text-sm font-semibold">{asBool(state.power) ? 'Bật' : state.power === false ? 'Tắt' : '—'}</p></div>
        <div className="rounded-xl bg-mist p-4"><p className="text-xs uppercase tracking-wide text-slate-500">PM2.5</p><p className="mt-2 text-sm font-semibold">{asText(state.pm25)} μg/m³</p></div>
        <div className="rounded-xl bg-mist p-4"><p className="text-xs uppercase tracking-wide text-slate-500">Chế độ</p><p className="mt-2 text-sm font-semibold">{asText(state.mode)}</p></div>
        <div className="rounded-xl bg-mist p-4"><p className="text-xs uppercase tracking-wide text-slate-500">Quạt</p><p className="mt-2 text-sm font-semibold">{asText(state.fan_level)}</p></div>
      </div>

      <div className="mt-5 flex flex-wrap items-center gap-2">
        <button type="button" onClick={() => void handleProperty('power', !asBool(state.power))} disabled={disabled} className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold text-white disabled:opacity-50 ${asBool(state.power) ? 'bg-teal hover:bg-teal/90' : 'bg-slate-500 hover:bg-slate-600'}`}><Power size={16} />{asBool(state.power) ? 'Tắt máy' : 'Bật máy'}</button>
        {(['auto', 'sleep', 'normal'] as const).map((value) => <button key={value} type="button" onClick={() => void handleProperty('mode', value)} disabled={disabled} className={`rounded-lg border px-3 py-2 text-xs font-semibold ${state.mode === value ? 'border-teal bg-teal/10 text-teal' : 'border-slate-300 text-slate-600'} disabled:opacity-50`}>{value}</button>)}
        {(['low', 'med', 'high'] as const).map((value) => <button key={value} type="button" onClick={() => void handleProperty('fan_level', value)} disabled={disabled} className={`rounded-lg border px-3 py-2 text-xs font-semibold ${state.fan_level === value ? 'border-teal bg-teal/10 text-teal' : 'border-slate-300 text-slate-600'} disabled:opacity-50`}>{value}</button>)}
        <button type="button" onClick={() => void handleProperty('child_lock', !asBool(state.child_lock))} disabled={disabled} className="inline-flex items-center gap-2 rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-600 disabled:opacity-50"><Lock size={15} />Khóa trẻ em</button>
        <button type="button" onClick={() => void handleProperty('light', !asBool(state.light))} disabled={disabled} className="inline-flex items-center gap-2 rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-600 disabled:opacity-50"><Lightbulb size={15} />Đèn</button>
      </div>
      <p className="mt-4 text-xs text-slate-500">Lọc: {asText(state.filter_life)}% · Chất lượng: {asText(state.air_quality)} · VOC: {asText(state.voc)} · Lỗi bitmap: {asText(state.fault)} · Tự tắt: {asText(state.auto_off)}</p>
    </section>
  )
}
