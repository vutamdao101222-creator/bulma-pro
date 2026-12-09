import { useEffect, useMemo, useState } from 'react'
import { Activity, ArrowRight, Bluetooth, CheckCircle2, Clock3, KeyRound, RefreshCw, Search, Shield, Wifi, XCircle } from 'lucide-react'
import { DeviceCard } from '../components/DeviceCard'
import { TuyaUartPanel } from '../components/TuyaUartPanel'
import { XiaomiTokenPanel } from '../components/XiaomiTokenPanel'
import { StatusPill } from '../components/StatusPill'
import { checkHealth, connectWifi, getBleStatus, getDeviceStatus, getSavedDevice, getWifiNetworks, getWifiStatus, probePairing, provisionWifi, runLabDiagnose, scanNetwork, startBleScan, stopBleScan, writeDeviceProperty } from '../services/api'
import type { BleSnapshot, BluetoothDevice, DeviceStatus, LabDiagnoseResponse, LanDevice, PairingSession, ScanData, WifiNetwork, WifiStatus } from '../types'

export function DashboardPage() {
  const [backendOnline, setBackendOnline] = useState(false)
  const [scanning, setScanning] = useState(false)
  const [scan, setScan] = useState<ScanData | null>(null)
  const [selected, setSelected] = useState<LanDevice | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [ble, setBle] = useState<BleSnapshot | null>(null)
  const [bluetoothError, setBluetoothError] = useState<string | null>(null)
  const [wifiNetworks, setWifiNetworks] = useState<WifiNetwork[]>([])
  const [wifiLoading, setWifiLoading] = useState(false)
  const [wifiError, setWifiError] = useState<string | null>(null)
  const [wifiMessage, setWifiMessage] = useState<string | null>(null)
  const [wifiStatus, setWifiStatus] = useState<WifiStatus | null>(null)
  const [pairing, setPairing] = useState<PairingSession>({ active: false, stage: 'idle' })
  const [pairingBusy, setPairingBusy] = useState(false)
  const [pairingError, setPairingError] = useState<string | null>(null)
  const [homeSsid, setHomeSsid] = useState('')
  const [homePassword, setHomePassword] = useState('')
  const [device, setDevice] = useState<DeviceStatus | null>(null)
  const [deviceBusy, setDeviceBusy] = useState(false)
  const [deviceError, setDeviceError] = useState<string | null>(null)
  const [labBusy, setLabBusy] = useState(false)
  const [labResult, setLabResult] = useState<LabDiagnoseResponse | null>(null)

  useEffect(() => {
    void checkHealth().then(setBackendOnline)
    void getBleStatus().then((response) => setBle(response.data)).catch(() => undefined)
    void refreshWifiNetworks()
    void refreshWifiStatus()
    void refreshDeviceStatus()
  }, [])

  // DHCP may assign a new address while the dashboard stays open. The
  // backend resolves the registered device by stable identity and persists
  // the new locator, so the visible connection state follows automatically.
  useEffect(() => {
    const timer = window.setInterval(() => {
      if (!deviceBusy) void refreshDeviceStatus()
    }, 10_000)
    return () => window.clearInterval(timer)
  }, [deviceBusy])

  useEffect(() => {
    if (!ble?.scanning) return undefined
    const timer = window.setInterval(() => {
      void getBleStatus().then((response) => setBle(response.data)).catch(() => undefined)
    }, 1000)
    return () => window.clearInterval(timer)
  }, [ble?.scanning])

  const candidateCount = useMemo(() => scan?.devices.filter((device) => device.compatible === 'candidate').length ?? 0, [scan])
  const layerNames = [
    ['subnet', 'Subnet'],
    ['icmp_arp', 'Ping / ARP'],
    ['miot_udp', 'MIoT UDP'],
    ['mdns', 'mDNS'],
    ['ssdp', 'SSDP'],
  ] as const

  async function handleScan() {
    setScanning(true)
    setError(null)
    try {
      const response = await scanNetwork()
      if (!response.success) throw new Error(response.error ?? 'LAN scan failed')
      setScan(response.data)
      // Never auto-select a generic LAN host (for example the router at .1).
      // Selection is reserved for a host that actually answered MIoT hello.
      setSelected(response.data.devices.find((device) => device.compatible === 'candidate') ?? null)
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Cannot reach backend')
    } finally {
      setScanning(false)
      setBackendOnline(await checkHealth())
    }
  }

  async function handleBluetoothStart() {
    setBluetoothError(null)
    try {
      const response = await startBleScan(15)
      setBle(response.data)
      if (!response.success) setBluetoothError(response.error ?? 'Bluetooth scan failed')
    } catch (reason) {
      setBluetoothError(reason instanceof Error ? reason.message : 'Cannot reach backend')
    }
  }

  async function handleBluetoothStop() {
    try {
      const response = await stopBleScan()
      setBle(response.data)
    } catch (reason) {
      setBluetoothError(reason instanceof Error ? reason.message : 'Cannot reach backend')
    }
  }

  async function refreshWifiNetworks() {
    setWifiLoading(true)
    setWifiError(null)
    try {
      const response = await getWifiNetworks()
        if (response.data.status !== 'ok') {
          throw new Error(response.data.error ?? 'Windows không cho phép đọc danh sách Wi-Fi')
        }
      setWifiNetworks(response.data.networks)
    } catch (reason) {
      setWifiError(reason instanceof Error ? reason.message : 'Cannot scan Windows Wi-Fi networks')
    } finally {
      setWifiLoading(false)
    }
  }

  async function refreshWifiStatus() {
    try {
      const response = await getWifiStatus()
      setWifiStatus(response.data.wifi)
      setPairing(response.data.session)
    } catch {
      // The main dashboard remains useful when Windows WLAN status is unavailable.
    }
  }

  async function refreshDeviceStatus() {
    try {
      // Hydrate the card from the encrypted registry first. This is fast and
      // keeps the registered device visible while a live LAN read is pending.
      const saved = await getSavedDevice()
      if (saved.success && saved.data.registered) {
        setDevice((current) => ({ ...current, ...saved.data }))
      }
    } catch {
      // The live request below remains the source of truth when available.
    }
    try {
      const response = await getDeviceStatus()
      setDevice((current) => ({ ...current, ...response.data }))
      if (!response.success && response.error) setDeviceError(response.error)
    } catch (reason) {
      setDeviceError(reason instanceof Error ? reason.message : 'Không thể đọc trạng thái Bulma Max')
    }
  }

  async function handleDeviceProperty(name: string, value: unknown) {
    setDeviceBusy(true)
    setDeviceError(null)
    try {
      const response = await writeDeviceProperty(name, value)
      if (!response.success) throw new Error(response.error ?? 'Device rejected the command')
      await refreshDeviceStatus()
    } catch (reason) {
      setDeviceError(reason instanceof Error ? reason.message : 'Không thể gửi lệnh tới Bulma Max')
    } finally {
      setDeviceBusy(false)
    }
  }

  async function handleLabDiagnose() {
    setLabBusy(true)
    setDeviceError(null)
    try {
      const response = await runLabDiagnose(false)
      setLabResult(response)
      if (!response.success && response.error) setDeviceError(response.error)
    } catch (reason) {
      setDeviceError(reason instanceof Error ? reason.message : 'Không thể chạy Lab probe')
    } finally {
      setLabBusy(false)
    }
  }

  async function handleWifiConnect(network: WifiNetwork) {
    if (!window.confirm(`Connect Windows to ${network.ssid}? This will disconnect the current Wi-Fi/LAN network.`)) return
    setWifiMessage(null)
    setWifiError(null)
    try {
      const response = await connectWifi(network.ssid)
      if (!response.success) throw new Error(response.error ?? 'Wi-Fi connection request failed')
      setWifiMessage(`Đã yêu cầu kết nối ${network.ssid}. Chờ Windows kết nối rồi bấm “Kiểm tra AP”.`)
      window.setTimeout(() => void refreshWifiStatus(), 2500)
    } catch (reason) {
      setWifiError(reason instanceof Error ? reason.message : 'Wi-Fi connection failed')
    }
  }

  async function handlePairingProbe() {
    if (!pairingSetupSsid) return
    setPairingBusy(true)
    setPairingError(null)
    setWifiMessage(null)
    try {
      const response = await probePairing(pairingSetupSsid)
      if (response.data.data) setPairing(response.data.data)
      if (!response.success) throw new Error(response.error ?? response.data.message)
      setWifiMessage(response.data.message)
    } catch (reason) {
      setPairingError(reason instanceof Error ? reason.message : 'Không thể kiểm tra AP Bulma Max')
    } finally {
      setPairingBusy(false)
      await refreshWifiStatus()
    }
  }

  async function handleProvision() {
    if (!pairing.session_id || !homeSsid.trim() || !homePassword) return
    if (!window.confirm(`Gửi cấu hình Wi-Fi nhà cho ${pairingSetupSsid}? Mật khẩu chỉ được gửi trực tiếp tới thiết bị trong mạng cục bộ.`)) return
    setPairingBusy(true)
    setPairingError(null)
    setWifiMessage(null)
    try {
      const response = await provisionWifi(pairing.session_id, homeSsid, homePassword)
      if (!response.success) throw new Error(response.error ?? response.data.message)
      setWifiMessage(response.data.message)
      setHomePassword('')
      setPairing((current) => ({ ...current, stage: response.data.stage }))
    } catch (reason) {
      setPairingError(reason instanceof Error ? reason.message : 'Không thể gửi cấu hình Wi-Fi')
    } finally {
      setPairingBusy(false)
    }
  }

  const pairingSetupSsid = wifiNetworks.find((network) => network.is_setup_network)?.ssid ?? ''

  return (
    <div className="min-h-screen bg-mist text-ink">
      <header className="border-b border-slate-200/80 bg-white/80 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-6 py-5 lg:px-8">
          <div className="flex items-center gap-3">
            <div className="rounded-xl bg-teal p-2.5 text-white"><Activity size={20} /></div>
            <div><p className="text-lg font-bold tracking-tight">Lumias Control</p><p className="text-xs text-slate-500">Independent LAN controller</p></div>
          </div>
          <StatusPill label={backendOnline ? 'Backend online' : 'Backend offline'} tone={backendOnline ? 'green' : 'amber'} />
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-6 py-10 lg:px-8">
        <section className="grid gap-6 lg:grid-cols-[1.2fr_0.8fr]">
          <div>
            <p className="text-sm font-semibold uppercase tracking-[0.18em] text-teal">Device management</p>
            <h1 className="mt-3 max-w-2xl text-4xl font-bold tracking-tight sm:text-5xl">Find devices on your local network.</h1>
            <p className="mt-5 max-w-xl text-base leading-7 text-slate-600">Scan only the network attached to this computer. Nothing is sent to Xiaomi Cloud, and no device state is invented when a host cannot be verified.</p>
            <div className="mt-7 flex flex-wrap gap-3">
            <button type="button" onClick={() => void handleScan()} disabled={scanning || !backendOnline} className="inline-flex items-center gap-2 rounded-xl bg-teal px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-teal/90 disabled:cursor-not-allowed disabled:bg-slate-300">
              {scanning ? <RefreshCw className="animate-spin" size={18} /> : <Search size={18} />}
              {scanning ? 'Scanning LAN…' : 'Scan local network'}
            </button>
            <button type="button" onClick={() => void (ble?.scanning ? handleBluetoothStop() : handleBluetoothStart())} disabled={!backendOnline} className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-5 py-3 text-sm font-semibold text-slate-700 shadow-sm transition hover:border-teal hover:text-teal disabled:cursor-not-allowed disabled:bg-slate-100">
              {ble?.scanning ? <RefreshCw className="animate-spin" size={18} /> : <Bluetooth size={18} />}
              {ble?.scanning ? 'Stop Bluetooth scan' : 'Start Bluetooth scan'}
            </button>
            </div>
            {error && <p className="mt-3 flex items-center gap-2 text-sm text-rose-700"><XCircle size={16} />{error}</p>}
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-panel">
            <p className="text-sm font-semibold text-slate-500">Current scan</p>
            <div className="mt-5 grid grid-cols-2 gap-3">
              <div className="rounded-xl bg-mist p-4"><Wifi className="text-teal" size={18} /><p className="mt-3 text-2xl font-bold">{scan?.interfaces.length ?? 0}</p><p className="text-xs text-slate-500">Active interfaces</p></div>
              <div className="rounded-xl bg-mist p-4"><Shield className="text-teal" size={18} /><p className="mt-3 text-2xl font-bold">{candidateCount}</p><p className="text-xs text-slate-500">MIoT candidates</p></div>
            </div>
            <div className="mt-5 flex items-center gap-2 text-xs text-slate-500"><Clock3 size={14} />{scan ? `Completed in ${scan.duration_ms} ms` : 'No scan completed yet'}</div>
            {scan?.skipped_networks.length ? <p className="mt-3 text-xs text-amber-700">Skipped: {scan.skipped_networks.join(', ')}</p> : null}
          </div>
        </section>

        <section className="mt-10 rounded-2xl border border-slate-200 bg-white p-6 shadow-panel">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h2 className="text-lg font-bold">Thêm Wi-Fi cho Bulma Max</h2>
              <p className="mt-1 max-w-3xl text-sm text-slate-500">Trình hướng dẫn kết nối cục bộ: tìm Wi-Fi tạm của máy, bắt tay MIoT và chỉ gửi Wi-Fi nhà sau khi thiết bị trả lời hợp lệ.</p>
            </div>
            <button type="button" onClick={() => void refreshWifiNetworks()} disabled={wifiLoading} className="inline-flex items-center gap-2 rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 hover:border-teal hover:text-teal disabled:opacity-50"><RefreshCw className={wifiLoading ? 'animate-spin' : ''} size={15} />Quét Wi-Fi</button>
          </div>

          <div className="mt-5 grid gap-3 md:grid-cols-4">
            {([
              ['1', 'Tìm AP', wifiNetworks.some((network) => network.is_setup_network)],
              ['2', 'Kết nối AP', wifiStatus?.ssid === pairingSetupSsid],
              ['3', 'Bắt tay', pairing.token_captured === true],
              ['4', 'Gửi Wi-Fi nhà', pairing.stage === 'wifi_config_sent' || pairing.stage === 'wifi_config_sent_no_ack'],
            ] as const).map(([number, label, complete]) => <div key={number} className={`rounded-xl p-3 ${complete ? 'bg-emerald-50 text-emerald-800' : 'bg-mist text-slate-600'}`}><p className="text-xs font-bold">{complete ? '✓' : number} · {label}</p></div>)}
          </div>

          {wifiError && <p className="mt-4 text-sm text-rose-700">{wifiError}</p>}
          {pairingError && <p className="mt-4 rounded-xl bg-rose-50 p-4 text-sm text-rose-800">{pairingError}</p>}
          {wifiMessage && <p className="mt-4 rounded-xl bg-emerald-50 p-4 text-sm text-emerald-800">{wifiMessage}</p>}

          <div className="mt-5 rounded-xl border border-teal/20 bg-teal/5 p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="font-semibold text-teal-900">Wi-Fi thiết bị được phát hiện</p>
                <p className="mt-1 text-xs text-teal-900/70">{pairingSetupSsid || 'Chưa thấy SSID dạng nwt-airp-lusair_mibtXXXX'}</p>
              </div>
              {pairingSetupSsid && <button type="button" onClick={() => void handleWifiConnect(wifiNetworks.find((network) => network.ssid === pairingSetupSsid)!)} className="rounded-lg bg-teal px-4 py-2 text-xs font-semibold text-white hover:bg-teal/90">Kết nối Wi-Fi thiết bị</button>}
            </div>
            {wifiStatus && <p className="mt-3 text-xs text-slate-600">Windows hiện tại: <span className="font-semibold">{wifiStatus.ssid ?? 'chưa kết nối'}</span>{wifiStatus.signal !== null ? ` · Signal ${wifiStatus.signal}%` : ''}</p>}
            <button type="button" onClick={() => void handlePairingProbe()} disabled={pairingBusy || !pairingSetupSsid} className="mt-4 inline-flex items-center gap-2 rounded-lg border border-teal px-4 py-2 text-xs font-semibold text-teal hover:bg-teal/10 disabled:opacity-50"><KeyRound size={15} />{pairingBusy ? 'Đang kiểm tra…' : 'Kiểm tra AP và bắt tay MIoT'}<ArrowRight size={14} /></button>
          </div>

          {pairing.token_captured && <div className="mt-5 rounded-xl border border-slate-200 p-4">
            <div className="flex items-center gap-2"><CheckCircle2 className="text-emerald-600" size={18} /><p className="font-semibold">Đã nhận phản hồi từ thiết bị</p></div>
            <p className="mt-2 text-xs text-slate-500">IP AP: {pairing.device_ip} · Device ID: {pairing.device_id} · Xác minh: {pairing.verification}</p>
            <p className="mt-2 text-xs text-amber-700">Token được giữ trong bộ nhớ backend, không hiển thị trên giao diện và chưa ghi vào log.</p>
            <div className="mt-4 grid gap-3 md:grid-cols-2">
              <label className="text-xs font-semibold text-slate-600">Wi-Fi nhà (SSID)<input value={homeSsid} onChange={(event) => setHomeSsid(event.target.value)} className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal outline-none focus:border-teal" placeholder="Tên Wi-Fi 2.4 GHz" /></label>
              <label className="text-xs font-semibold text-slate-600">Mật khẩu Wi-Fi<input type="password" value={homePassword} onChange={(event) => setHomePassword(event.target.value)} className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal outline-none focus:border-teal" placeholder="Mật khẩu Wi-Fi nhà" /></label>
            </div>
            <button type="button" onClick={() => void handleProvision()} disabled={pairingBusy || !homeSsid.trim() || !homePassword} className="mt-4 rounded-lg bg-ink px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50">Gửi cấu hình Wi-Fi cho Bulma Max</button>
            <p className="mt-3 text-xs text-slate-500">Không gửi Xiaomi Cloud, uid hoặc bindkey. Nếu firmware bắt buộc binding chính thức, hệ thống sẽ báo từ chối thay vì giả lập thành công.</p>
          </div>}

          {wifiNetworks.filter((network) => network.is_setup_network).length === 0 && <p className="mt-5 rounded-xl bg-slate-50 p-4 text-sm text-slate-600">Chưa phát hiện AP thiết bị trong lần quét Windows gần nhất.</p>}
        </section>

        <section className="mt-10 rounded-2xl border border-slate-200 bg-white p-6 shadow-panel">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div><h2 className="text-lg font-bold">Bulma Max Control</h2><p className="mt-1 text-sm text-slate-500">Điều khiển trực tiếp qua LAN bằng token đã mã hóa trên Windows.</p></div>
            <div className="flex flex-wrap gap-2"><button type="button" onClick={() => void refreshDeviceStatus()} disabled={deviceBusy || labBusy} className="inline-flex items-center gap-2 rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 hover:border-teal hover:text-teal disabled:opacity-50"><RefreshCw size={15} />Đọc trạng thái</button><button type="button" onClick={() => void handleLabDiagnose()} disabled={deviceBusy || labBusy || !device?.registered} className="inline-flex items-center gap-2 rounded-lg border border-amber-300 px-3 py-2 text-xs font-semibold text-amber-800 hover:border-amber-500 disabled:opacity-50"><Activity size={15} />{labBusy ? 'Đang probe…' : 'Lab probe LAN'}</button></div>
          </div>
          {deviceError && <p className="mt-4 rounded-xl bg-rose-50 p-4 text-sm text-rose-800">{deviceError}</p>}
          {labResult && <details className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-950"><summary className="cursor-pointer font-semibold">Kết quả Lab probe (không chứa token)</summary><pre className="mt-3 max-h-72 overflow-auto whitespace-pre-wrap font-mono">{JSON.stringify(labResult, null, 2)}</pre></details>}
          {!device?.registered && <div className="mt-5 rounded-xl bg-slate-50 p-5 text-sm text-slate-600">Chưa có thiết bị được lưu an toàn. Hoàn thành provisioning Wi-Fi một lần để đăng ký Bulma Max.</div>}
          {device?.registered && <div className="mt-5">
            <div className="grid gap-3 sm:grid-cols-4"><div className="rounded-xl bg-mist p-4"><p className="text-xs uppercase tracking-wide text-slate-500">Thiết bị</p><p className="mt-2 text-sm font-semibold">{device.model ?? 'Lumias Bulma Max'}</p></div><div className="rounded-xl bg-mist p-4"><p className="text-xs uppercase tracking-wide text-slate-500">LAN</p><p className="mt-2 text-sm font-semibold">{device.authenticated === false ? 'Tìm thấy / Chưa xác thực' : device.reachable ? 'Đã xác thực' : 'Offline'}</p></div><div className="rounded-xl bg-mist p-4"><p className="text-xs uppercase tracking-wide text-slate-500">IP</p><p className="mt-2 font-mono text-sm font-semibold">{device.ip ?? 'Discovering'}</p></div><div className="rounded-xl bg-mist p-4"><p className="text-xs uppercase tracking-wide text-slate-500">PM1</p><p className="mt-2 text-sm font-semibold">{String(device.state?.pm1 ?? '—')} µg/m³</p></div></div>
            <div className="mt-5 flex flex-wrap items-center gap-3"><button type="button" onClick={() => void handleDeviceProperty('power', !Boolean(device.state?.power))} disabled={deviceBusy || !device.reachable || device.authenticated === false} className={`rounded-lg px-4 py-2 text-sm font-semibold text-white disabled:opacity-50 ${device.state?.power ? 'bg-teal hover:bg-teal/90' : 'bg-slate-500 hover:bg-slate-600'}`}>{device.state?.power ? 'Tắt máy' : 'Bật máy'}</button><span className="text-sm text-slate-600">Chế độ: {device.state?.mode === 0 ? 'Auto' : device.state?.mode === 1 ? 'Sleep' : device.state?.mode === 2 ? 'Fan' : '—'}</span><span className="text-sm text-slate-600">Quạt: {String(device.state?.fan_level ?? '—')}</span></div>
            <div className="mt-4 flex flex-wrap gap-2"><span className="mr-2 self-center text-xs font-semibold uppercase tracking-wide text-slate-500">Mode</span>{[['Auto', 0], ['Sleep', 1], ['Fan', 2]].map(([label, value]) => <button key={label} type="button" onClick={() => void handleDeviceProperty('mode', value)} disabled={deviceBusy || !device.reachable || device.authenticated === false} className={`rounded-lg border px-3 py-2 text-xs font-semibold ${device.state?.mode === value ? 'border-teal bg-teal/10 text-teal' : 'border-slate-300 text-slate-600'} disabled:opacity-50`}>{label}</button>)}<span className="ml-4 mr-2 self-center text-xs font-semibold uppercase tracking-wide text-slate-500">Fan</span>{[[1, 'Low'], [2, 'Medium'], [3, 'High']].map(([value, label]) => <button key={value} type="button" onClick={() => void handleDeviceProperty('fan_level', value)} disabled={deviceBusy || !device.reachable || device.authenticated === false} className={`rounded-lg border px-3 py-2 text-xs font-semibold ${device.state?.fan_level === value ? 'border-teal bg-teal/10 text-teal' : 'border-slate-300 text-slate-600'} disabled:opacity-50`}>{label}</button>)}</div>
            <p className="mt-4 text-xs text-slate-500">VOC: {String(device.state?.voc ?? '—')} · Filter: {String(device.state?.filter_life ?? '—')}% · Fault: {String(device.state?.fault ?? 0)}</p>
          </div>}
        </section>

        <section className="mt-10 rounded-2xl border border-slate-200 bg-white p-6 shadow-panel"><div className="flex items-center justify-between"><div><h2 className="text-lg font-bold">Bluetooth discovery</h2><p className="mt-1 text-sm text-slate-500">Optional BLE scan from this Windows computer. Discovery does not prove control support.</p></div><Bluetooth className="text-teal" size={21} /></div><div className="mt-5 grid gap-3 sm:grid-cols-3"><div className="rounded-xl bg-mist p-4"><p className="text-xs uppercase tracking-wide text-slate-500">Adapter</p><p className="mt-2 text-sm font-semibold">{ble?.adapter.adapter_present === true ? 'Detected' : ble?.adapter.adapter_present === false ? 'Not found' : 'Checking'}</p></div><div className="rounded-xl bg-mist p-4"><p className="text-xs uppercase tracking-wide text-slate-500">Bluetooth</p><p className="mt-2 text-sm font-semibold">{ble?.adapter.bluetooth_enabled === true ? 'Enabled' : ble?.adapter.bluetooth_enabled === false ? 'Disabled' : 'Unknown'}</p></div><div className="rounded-xl bg-mist p-4"><p className="text-xs uppercase tracking-wide text-slate-500">Scan status</p><p className="mt-2 text-sm font-semibold">{ble?.status ?? 'idle'}{ble?.scanning ? ` · ${ble.duration}s` : ''}</p></div></div>{bluetoothError && <p className="mt-4 text-sm text-rose-700">{bluetoothError}</p>}{ble?.devices.length === 0 && ble?.status === 'completed' && <p className="mt-4 rounded-xl bg-amber-50 p-4 text-sm text-amber-800">No BLE advertisements were received. This does not prove the purifier has no Bluetooth; it may be Wi-Fi-only or not advertising.</p>}{(!ble || (ble.status === 'idle' && ble.devices.length === 0)) && <p className="mt-4 text-sm text-slate-500">No Bluetooth scan performed yet.</p>}{ble && ble.devices.length > 0 && <div className="mt-5 grid gap-3 md:grid-cols-2">{ble.devices.map((device: BluetoothDevice) => <div key={device.address} className={`rounded-xl border p-4 ${device.identification?.classification === 'possible_lumias' ? 'border-teal/30 bg-teal/5' : 'border-slate-200 bg-mist'}`}><div className="flex items-center justify-between gap-3"><p className="font-semibold">{device.name}</p>{device.identification?.classification === 'possible_lumias' && <span className="rounded-full bg-teal/10 px-2 py-1 text-xs font-semibold text-teal">Possible Lumias</span>}</div><p className="mt-2 font-mono text-xs text-slate-500">{device.address}</p><p className="mt-2 text-xs text-slate-500">RSSI: {device.rssi ?? 'unknown'} · {device.identification?.code ?? 'IDENTIFICATION_UNVERIFIED'}</p><p className="mt-2 text-xs text-slate-500">Manufacturer data: {Object.keys(device.manufacturer_data ?? {}).length} · Services: {device.service_uuids.length}</p><details className="mt-3 rounded-lg border border-slate-200 bg-white/70 p-3"><summary className="cursor-pointer text-xs font-semibold text-slate-600">Advertising details</summary><p className="mt-3 break-all font-mono text-[11px] text-slate-500">Manufacturer: {JSON.stringify(device.manufacturer_data ?? {})}</p><p className="mt-2 break-all font-mono text-[11px] text-slate-500">Service data: {JSON.stringify(device.service_data ?? {})}</p><p className="mt-2 break-all font-mono text-[11px] text-slate-500">Service UUIDs: {device.service_uuids.join(', ') || 'none'}</p><p className="mt-2 text-[11px] text-slate-500">Last seen: {device.last_seen ?? 'unknown'}</p></details></div>)}</div>}</section>

        <TuyaUartPanel />

        <XiaomiTokenPanel onImported={() => void refreshDeviceStatus()} />

        <section className="mt-12">
          <div className="flex items-end justify-between gap-4"><div><h2 className="text-2xl font-bold tracking-tight">Discovered devices</h2><p className="mt-1 text-sm text-slate-500">Only observed hosts are shown. Select a candidate to continue device setup.</p></div>{scan && <span className="text-sm text-slate-500">{scan.devices.length} host{scan.devices.length === 1 ? '' : 's'}</span>}</div>
          {!scan && <div className="mt-6 rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center"><Search className="mx-auto text-slate-400" size={30} /><p className="mt-4 font-semibold">Ready to scan</p><p className="mt-1 text-sm text-slate-500">Start a scan to populate this list from the active LAN.</p></div>}
          {scan && scan.devices.length === 0 && <div className="mt-6 rounded-2xl border border-amber-200 bg-amber-50 p-6 text-sm text-amber-800">No active host was observed. Check that the computer and purifier are on the same non-guest network and try again.</div>}
          {scan && scan.devices.length > 0 && <div className="mt-6 grid gap-4 md:grid-cols-2 xl:grid-cols-3">{scan.devices.map((device) => <DeviceCard key={`${device.ip}-${device.mac ?? ''}`} device={device} selected={selected?.ip === device.ip} onSelect={() => setSelected(device)} />)}</div>}
        </section>

        {scan && <section className="mt-10 rounded-2xl border border-slate-200 bg-white p-6 shadow-panel"><div className="flex items-center justify-between"><div><h2 className="text-lg font-bold">Discovery layers</h2><p className="mt-1 text-sm text-slate-500">Each method is reported independently; no response is not treated as device absence.</p></div><Shield className="text-teal" size={20} /></div><div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">{layerNames.map(([key, label]) => { const layer = scan.layers[key]; const responded = layer?.status === 'responded' || layer?.status === 'ok'; return <div key={key} className="rounded-xl bg-mist p-4"><p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</p><p className={`mt-2 text-sm font-semibold ${responded ? 'text-emerald-700' : 'text-slate-500'}`}>{layer?.status ?? 'not_run'}</p><p className="mt-1 text-xs text-slate-500">{layer?.response_count ?? layer?.host_count ?? 0} response{(layer?.response_count ?? layer?.host_count ?? 0) === 1 ? '' : 's'}</p></div> })}</div></section>}

        {selected && <section className="mt-8 rounded-2xl border border-teal/20 bg-teal/5 p-5 text-sm text-teal-900"><div className="flex items-center gap-2 font-semibold"><CheckCircle2 size={18} />MIoT candidate selected: {selected.ip}</div><p className="mt-2 text-teal-900/75">Model verification and real property reads will be enabled only after the device adapter completes an authenticated LAN check.</p></section>}
        {scan && !selected && <section className="mt-8 rounded-2xl border border-slate-200 bg-white p-5 text-sm text-slate-600"><div className="flex items-center gap-2 font-semibold text-slate-800"><Shield size={18} />No MIoT candidate selected</div><p className="mt-2">The listed hosts answered the network probe, but none answered the MIoT discovery packet. The router and other unknown hosts are intentionally not treated as Lumias devices.</p></section>}
      </main>
    </div>
  )
}
