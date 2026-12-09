import { KeyRound, ShieldCheck } from 'lucide-react'
import { useState } from 'react'
import { importXiaomiToken } from '../services/api'

type XiaomiTokenPanelProps = { onImported: () => void }

export function XiaomiTokenPanel({ onImported }: XiaomiTokenPanelProps) {
  const [ip, setIp] = useState('')
  const [deviceId, setDeviceId] = useState('')
  const [token, setToken] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true); setError(null); setMessage(null)
    try {
      const response = await importXiaomiToken(ip.trim(), deviceId.trim(), token.trim())
      if (!response.success) throw new Error(response.error ?? 'Không xác minh được thiết bị qua Wi-Fi')
      setMessage(`Đã lưu token an toàn và xác minh Bulma Max tại ${response.data?.ip ?? ip}`)
      setToken('')
      onImported()
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Nhập token thất bại')
    } finally { setBusy(false) }
  }

  return (
    <section className="mt-10 rounded-2xl border border-teal/20 bg-white p-6 shadow-panel">
      <div className="flex items-start gap-3"><div className="rounded-xl bg-teal/10 p-3 text-teal"><KeyRound size={21} /></div><div><h2 className="text-lg font-bold">Điều khiển Bulma Max qua Wi-Fi</h2><p className="mt-1 max-w-3xl text-sm text-slate-500">Dùng kết quả từ Xiaomi Cloud Tokens Extractor để điều khiển MIoT LAN trực tiếp, không cần UART sau khi token đã được lấy.</p></div></div>
      <form onSubmit={(event) => void handleSubmit(event)} className="mt-5 grid gap-3 md:grid-cols-3">
        <label className="text-xs font-semibold text-slate-600">IP Bulma Max<input required value={ip} onChange={(event) => setIp(event.target.value)} placeholder="192.168.1.50" className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal outline-none focus:border-teal" /></label>
        <label className="text-xs font-semibold text-slate-600">Device ID / DID<input required value={deviceId} onChange={(event) => setDeviceId(event.target.value)} placeholder="123456789" className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal outline-none focus:border-teal" /></label>
        <label className="text-xs font-semibold text-slate-600">Token 32 ký tự HEX<input required minLength={32} maxLength={32} value={token} onChange={(event) => setToken(event.target.value)} placeholder="abcdef..." type="password" className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm font-normal outline-none focus:border-teal" /></label>
        <div className="md:col-span-3 flex flex-wrap items-center gap-3"><button type="submit" disabled={busy || token.length !== 32} className="inline-flex items-center gap-2 rounded-lg bg-teal px-4 py-2 text-sm font-semibold text-white hover:bg-teal/90 disabled:opacity-50"><ShieldCheck size={16} />{busy ? 'Đang xác minh...' : 'Lưu và kết nối Wi-Fi'}</button><p className="text-xs text-slate-500">Model cố định: <code>nwt.airp.lusair</code></p></div>
      </form>
      {error && <p className="mt-4 rounded-xl bg-rose-50 p-4 text-sm text-rose-800">{error}</p>}
      {message && <p className="mt-4 rounded-xl bg-emerald-50 p-4 text-sm text-emerald-800">{message}</p>}
      <p className="mt-4 text-xs text-slate-500">Token chỉ được gửi tới backend cục bộ và lưu bằng Windows DPAPI; không hiển thị lại trên giao diện.</p>
    </section>
  )
}
