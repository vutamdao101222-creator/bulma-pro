export type LocalInterface = {
  name: string
  ip: string
  netmask: string
  network: string
}

export type LanDevice = {
  ip: string
  mac: string | null
  hostname: string | null
  reachable: boolean
  protocol: string
  device_id: string | null
  token_available: boolean
  model: string | null
  compatible: 'candidate' | 'unknown'
  discovery_sources: string[]
}

export type ScanData = {
  interfaces: LocalInterface[]
  devices: LanDevice[]
  scanned_at: string
  duration_ms: number
  skipped_networks: string[]
  layers: Record<string, {
    status: string
    response_count?: number
    host_count?: number
    interfaces?: LocalInterface[]
    skipped_networks?: string[]
    records?: Array<Record<string, unknown>>
  }>
  note: string
}

export type ScanResponse = {
  success: boolean
  connection: string
  data: ScanData
  error: string | null
}

export type BluetoothDevice = {
  id?: string
  address: string
  name: string
  rssi: number | null
  manufacturer_data?: Record<string, string>
  service_data?: Record<string, string>
  service_uuids: string[]
  likely_lumias: boolean
  control_verified: boolean
  last_seen?: string
  identification?: {
    classification: string
    code: string
    model: string | null
  }
}

export type BluetoothResponse = {
  success: boolean
  connection: string
  data: {
    status: string
    devices: BluetoothDevice[]
    scanned_at?: string
    note?: string
    error?: string | null
  }
  error: string | null
}

export type BleSnapshot = {
  status: string
  scanning: boolean
  duration: number
  started_at: string | null
  last_error: string | null
  adapter: {
    adapter_present: boolean | null
    bluetooth_enabled: boolean | null
    ble_supported: boolean | null
    backend: string
    error: string | null
  }
  devices: BluetoothDevice[]
}

export type BleStatusResponse = {
  success: boolean
  connection: string
  data: BleSnapshot
  error: string | null
}

export type WifiNetwork = {
  ssid: string
  signal: number | null
  authentication: string | null
  encryption: string | null
  bssids: Array<{ bssid: string; signal: number | null }>
  is_setup_network: boolean
  model_hint: string | null
  setup_kind: string | null
  suffix: string | null
  identification: string
}

export type WifiNetworksResponse = {
  success: boolean
  connection: string
  data: { status: string; networks: WifiNetwork[]; error: string | null }
  error: string | null
}

export type WifiStatus = {
  status: string
  ssid: string | null
  bssid: string | null
  signal: number | null
  error: string | null
}

export type PairingSession = {
  active: boolean
  session_id?: string
  setup_ssid?: string
  device_ip?: string
  device_id?: string
  stage: string
  model?: string | null
  verification?: string
  token_captured?: boolean
  created_at?: number
}

export type PairingStatusResponse = {
  success: boolean
  connection: string
  data: { session: PairingSession; wifi: WifiStatus }
  error: string | null
}

export type PairingResponse = {
  success: boolean
  connection: string
  data: {
    status: string
    stage: string
    message: string
    wifi?: WifiStatus
    data?: PairingSession | null
    device_response?: Record<string, unknown>
  }
  error: string | null
}

export type DeviceStatus = {
  registered: boolean
  reachable?: boolean
  authenticated?: boolean
  ip?: string | null
  device_id?: string | null
  mac?: string | null
  model?: string | null
  firmware?: string | null
  state?: Record<string, unknown>
}

export type DeviceStatusResponse = {
  success: boolean
  connection: string
  data: DeviceStatus
  error: string | null
}

export type DeviceWriteResponse = {
  success: boolean
  connection: string
  data: { requested: unknown; verified: boolean; value?: unknown } | null
  error: string | null
}

export type LabDiagnoseResponse = {
  success: boolean
  connection: string
  data: {
    ip: string
    device_id: string
    attempts: Array<{
      token_source: string
      checks: Array<Record<string, unknown>>
      idempotent_write: Record<string, unknown>
    }>
  } | null
  error: string | null
}

export type XiaomiTokenImportResponse = {
  success: boolean
  connection: string
  data: DeviceStatus | null
  error: string | null
}

export type UartPort = {
  device: string
  description: string
  manufacturer: string | null
  serial_number: string | null
}

export type UartConfig = {
  configured: boolean
  port: string | null
  baudrate: number
  timeout: number
  state?: Record<string, unknown>
  verified?: boolean
  datapoints?: Array<{
    name: string
    dpid: number
    data_type: number
    writable: boolean
    values: string[]
  }>
}

export type UartResponse = {
  success: boolean
  connection: string
  data: UartConfig & { requested?: unknown; value?: unknown }
  error: string | null
}
