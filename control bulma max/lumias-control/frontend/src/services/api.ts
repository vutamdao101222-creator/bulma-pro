import axios from 'axios'
import type { BleStatusResponse, BluetoothResponse, DeviceStatusResponse, DeviceWriteResponse, LabDiagnoseResponse, PairingResponse, PairingStatusResponse, ScanResponse, UartPort, UartResponse, WifiNetworksResponse, XiaomiTokenImportResponse } from '../types'

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL ?? 'http://127.0.0.1:8000',
  timeout: 30_000,
})

export async function checkHealth(): Promise<boolean> {
  try {
    const response = await api.get('/api/health')
    return response.data?.success === true
  } catch {
    return false
  }
}

export async function scanNetwork(): Promise<ScanResponse> {
  const response = await api.post<ScanResponse>('/api/network/scan')
  return response.data
}

export async function scanBluetooth(): Promise<BluetoothResponse> {
  const response = await api.post<BluetoothResponse>('/api/bluetooth/scan')
  return response.data
}

export async function getBleStatus(): Promise<BleStatusResponse> {
  const response = await api.get<BleStatusResponse>('/api/ble/status')
  return response.data
}

export async function startBleScan(duration = 15): Promise<BleStatusResponse> {
  const response = await api.post<BleStatusResponse>(`/api/ble/scan/start?duration=${duration}`)
  return response.data
}

export async function stopBleScan(): Promise<BleStatusResponse> {
  const response = await api.post<BleStatusResponse>('/api/ble/scan/stop')
  return response.data
}

export async function getWifiNetworks(): Promise<WifiNetworksResponse> {
  const response = await api.get<WifiNetworksResponse>('/api/wifi/networks')
  return response.data
}

export async function connectWifi(ssid: string): Promise<WifiNetworksResponse> {
  const response = await api.post<WifiNetworksResponse>('/api/wifi/connect', { ssid })
  return response.data
}

export async function getWifiStatus(): Promise<PairingStatusResponse> {
  const response = await api.get<PairingStatusResponse>('/api/pairing/status')
  return response.data
}

export async function probePairing(setupSsid: string): Promise<PairingResponse> {
  const response = await api.post<PairingResponse>('/api/pairing/probe', { setup_ssid: setupSsid })
  return response.data
}

export async function provisionWifi(sessionId: string, ssid: string, password: string): Promise<PairingResponse> {
  const response = await api.post<PairingResponse>('/api/pairing/provision', {
    session_id: sessionId,
    ssid,
    password,
  })
  return response.data
}

export async function getDeviceStatus(): Promise<DeviceStatusResponse> {
  const response = await api.get<DeviceStatusResponse>('/api/device/status')
  return response.data
}

export async function getSavedDevice(): Promise<DeviceStatusResponse> {
  const response = await api.get<DeviceStatusResponse>('/api/device/saved')
  return response.data
}

export async function writeDeviceProperty(name: string, value: unknown): Promise<DeviceWriteResponse> {
  const response = await api.post<DeviceWriteResponse>('/api/device/property', { name, value })
  return response.data
}

export async function runLabDiagnose(writeTest = false): Promise<LabDiagnoseResponse> {
  const response = await api.post<LabDiagnoseResponse>('/api/device/lab-diagnose', { write_test: writeTest })
  return response.data
}

export async function importXiaomiToken(ip: string, deviceId: string, token: string, model = 'nwt.airp.lusair'): Promise<XiaomiTokenImportResponse> {
  const response = await api.post<XiaomiTokenImportResponse>('/api/device/import-xiaomi-token', {
    ip,
    device_id: deviceId,
    token,
    model,
  })
  return response.data
}

export async function getUartPorts(): Promise<{ success: boolean; data: UartPort[]; error: string | null }> {
  const response = await api.get('/api/uart/ports')
  return response.data
}

export async function getUartConfig(): Promise<UartResponse> {
  const response = await api.get<UartResponse>('/api/uart/config')
  return response.data
}

export async function connectUart(port: string): Promise<UartResponse> {
  const response = await api.post<UartResponse>('/api/uart/connect', { port, baudrate: 9600, timeout: 2 })
  return response.data
}

export async function disconnectUart(): Promise<UartResponse> {
  const response = await api.post<UartResponse>('/api/uart/disconnect')
  return response.data
}

export async function getUartStatus(): Promise<UartResponse> {
  const response = await api.get<UartResponse>('/api/uart/status')
  return response.data
}

export async function writeUartProperty(name: string, value: unknown): Promise<UartResponse> {
  const response = await api.post<UartResponse>('/api/uart/property', { name, value })
  return response.data
}
