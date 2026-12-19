import {PermissionsAndroid, Platform} from 'react-native';
import {BleManager, State as BleState, type Subscription} from 'react-native-ble-plx';

export const PROVISIONING_UUID = {
  service: '6f8d1000-7e2b-4d2e-9b7c-1a42d53a0000',
  identity: '6f8d1001-7e2b-4d2e-9b7c-1a42d53a0000',
  command: '6f8d1002-7e2b-4d2e-9b7c-1a42d53a0000',
  status: '6f8d1003-7e2b-4d2e-9b7c-1a42d53a0000',
  networks: '6f8d1004-7e2b-4d2e-9b7c-1a42d53a0000',
} as const;

export type DiscoveryState = 'idle' | 'checking' | 'scanning' | 'found' | 'unsupported' | 'permission-denied' | 'error';
export type DiscoveredDevice = {
  key: string;
  deviceId?: string;
  bleDeviceId?: string;
  advertisedName: string;
  model: 'bulma-max' | 'unknown';
  transport: 'ble' | 'mdns' | 'softap';
  address?: string;
  port?: number;
  pairingSessionId?: string;
  physicalProof?: string;
  publicKey?: string;
  publicKeyFingerprint?: string;
  firmwareVersion?: string;
  provisioningAvailable: boolean;
};
export type DiscoveryStatus = {state: DiscoveryState; message: string; bluetooth?: string; permission?: string};
export type WifiNetwork = {ssid: string; rssi: number; secured: boolean};
export type ProvisioningEvent = {
  type: string;
  state?: string;
  message?: string;
  deviceId?: string;
  deviceAuthUid?: string;
  ssid?: string;
  rssi?: number;
  secured?: boolean;
};
export type DeviceIdentity = {deviceId: string; model: string; name: string; firmwareVersion?: string};

let manager: BleManager | undefined;
const getManager = () => manager ?? (manager = new BleManager());
const decode64 = (input: string) => {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  let bits = 0, value = 0;
  const bytes: number[] = [];
  for (const char of input) {
    if (char === '=') break;
    const digit = alphabet.indexOf(char);
    if (digit < 0) continue;
    value = (value << 6) | digit; bits += 6;
    if (bits >= 8) { bits -= 8; bytes.push((value >> bits) & 255); }
  }
  return decodeURIComponent(bytes.map(byte => `%${byte.toString(16).padStart(2, '0')}`).join(''));
};
const encode64 = (value: string) => {
  const utf8 = unescape(encodeURIComponent(value));
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  let out = '';
  for (let index = 0; index < utf8.length; index += 3) {
    const a = utf8.charCodeAt(index), hasB = index + 1 < utf8.length, hasC = index + 2 < utf8.length;
    const b = hasB ? utf8.charCodeAt(index + 1) : 0, c = hasC ? utf8.charCodeAt(index + 2) : 0;
    out += alphabet[a >> 2] + alphabet[((a & 3) << 4) | (b >> 4)];
    out += hasB ? alphabet[((b & 15) << 2) | (c >> 6)] : '=';
    out += hasC ? alphabet[c & 63] : '=';
  }
  return out;
};
const parseNotify = (encoded: string | null): ProvisioningEvent | undefined => {
  if (!encoded) return undefined;
  try { return JSON.parse(decode64(encoded)) as ProvisioningEvent; } catch { return undefined; }
};

export async function requestDiscoveryPermissions() {
  if (Platform.OS !== 'android') return {granted: true, message: ''};
  const version = Number(Platform.Version);
  const permissions: string[] = version >= 31
    ? [PermissionsAndroid.PERMISSIONS.BLUETOOTH_SCAN, PermissionsAndroid.PERMISSIONS.BLUETOOTH_CONNECT]
    : [PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION];
  if (version >= 33 && PermissionsAndroid.PERMISSIONS.NEARBY_WIFI_DEVICES) permissions.push(PermissionsAndroid.PERMISSIONS.NEARBY_WIFI_DEVICES);
  const result = await PermissionsAndroid.requestMultiple(permissions as never);
  const granted = permissions.every(permission => result[permission as keyof typeof result] === PermissionsAndroid.RESULTS.GRANTED);
  return {granted, message: granted ? '' : version >= 31 ? 'Cấp quyền Thiết bị lân cận để tìm Bulma Max.' : 'Cấp quyền Vị trí khi dùng ứng dụng để Android cho phép quét BLE.'};
}

export async function discoverNearbyDevices(onDevice: (device: DiscoveredDevice) => void, onStatus: (status: DiscoveryStatus) => void, timeoutMs = 30_000) {
  let stopped = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const found = new Set<string>();
  onStatus({state: 'checking', message: 'Đang kiểm tra quyền Bluetooth…'});
  const permissions = await requestDiscoveryPermissions();
  if (!permissions.granted) { onStatus({state: 'permission-denied', message: permissions.message, permission: permissions.message}); return () => undefined; }
  const ble = getManager();
  const state = await ble.state();
  if (state !== BleState.PoweredOn) { onStatus({state: 'unsupported', bluetooth: state, message: 'Bật Bluetooth để tìm thiết bị Lumias.'}); return () => undefined; }
  onStatus({state: 'scanning', bluetooth: state, message: 'Đang quét thiết bị Bulma Max ở gần…'});
  ble.startDeviceScan([PROVISIONING_UUID.service], {allowDuplicates: false}, (error, device) => {
    if (stopped) return;
    if (error) { onStatus({state: 'error', message: 'Không quét được BLE. Hãy kiểm tra Bluetooth và thử lại.'}); return; }
    if (!device || found.has(device.id)) return;
    found.add(device.id);
    onDevice({key: `ble:${device.id}`, bleDeviceId: device.id, advertisedName: device.localName || device.name || 'Lumias Bulma Max', model: 'bulma-max', transport: 'ble', provisioningAvailable: true});
    onStatus({state: 'found', message: 'Đã phát hiện ESP32 Lumias ở gần.'});
  });
  timer = setTimeout(() => {
    if (stopped) return;
    if (!found.size) onStatus({state: 'unsupported', message: 'Chưa tìm thấy ESP32 Lumias. Kiểm tra nguồn thiết bị và thử lại.'});
    stop();
  }, timeoutMs);
  const stop = () => {
    if (stopped) return;
    stopped = true;
    if (timer) clearTimeout(timer);
    ble.stopDeviceScan();
  };
  return stop;
}

export type ProvisioningSession = {
  identity: DeviceIdentity;
  scanWifi: () => Promise<void>;
  configureWifi: (ssid: string, password: string) => Promise<void>;
  authorizeOwner: (uid: string, idToken: string) => Promise<void>;
  disconnect: () => Promise<void>;
};

export async function connectProvisioningDevice(device: DiscoveredDevice, onEvent: (event: ProvisioningEvent) => void): Promise<ProvisioningSession> {
  if (!device.bleDeviceId || !device.provisioningAvailable) throw new Error('BLE_PROVISIONING_UNAVAILABLE');
  const ble = getManager();
  const connected = await ble.connectToDevice(device.bleDeviceId, {timeout: 15_000});
  let negotiated = connected;
  if (Platform.OS === 'android') {
    try { negotiated = await connected.requestMTU(247); } catch { /* use the native default MTU */ }
  }
  const discovered = await negotiated.discoverAllServicesAndCharacteristics();
  const chunkSize = Math.max(4, Math.min(160, (negotiated.mtu || 23) - 15));
  const identityChar = await discovered.readCharacteristicForService(PROVISIONING_UUID.service, PROVISIONING_UUID.identity);
  const identity = parseNotify(identityChar.value) as DeviceIdentity | undefined;
  if (!identity?.deviceId || identity.model !== 'bulma-max') { await discovered.cancelConnection(); throw new Error('DEVICE_IDENTITY_INVALID'); }
  const subscriptions: Subscription[] = [];
  const addMonitor = async (uuid: string) => discovered.monitorCharacteristicForService(PROVISIONING_UUID.service, uuid, (error, characteristic) => {
    if (error) { onEvent({type: 'error', state: 'ble-disconnected', message: 'Kết nối Bluetooth với ESP32 bị gián đoạn. Kết nối lại để tiếp tục.'}); return; }
    if (!characteristic) return;
    const event = parseNotify(characteristic.value);
    if (event) onEvent(event);
  });
  subscriptions.push(await addMonitor(PROVISIONING_UUID.status), await addMonitor(PROVISIONING_UUID.networks));
  const writeTransfer = async (kind: 'wifi' | 'owner', value: unknown) => {
    const json = JSON.stringify(value);
    const encoded = encode64(json);
    const chunks: string[] = [];
    for (let i = 0; i < encoded.length; i += chunkSize) chunks.push(encoded.slice(i, i + chunkSize));
    await discovered.writeCharacteristicWithResponseForService(PROVISIONING_UUID.service, PROVISIONING_UUID.command, encode64(`BEGIN|${kind}|${chunks.length}`));
    for (let index = 0; index < chunks.length; index++) {
      await discovered.writeCharacteristicWithResponseForService(PROVISIONING_UUID.service, PROVISIONING_UUID.command, encode64(`CHUNK|${index}|${chunks[index]}`));
    }
    await discovered.writeCharacteristicWithResponseForService(PROVISIONING_UUID.service, PROVISIONING_UUID.command, encode64('COMMIT'));
  };
  return {
    identity,
    scanWifi: async () => { onEvent({type: 'scan', state: 'requesting'}); await discovered.writeCharacteristicWithResponseForService(PROVISIONING_UUID.service, PROVISIONING_UUID.command, encode64('SCAN_WIFI')); },
    configureWifi: async (ssid, password) => writeTransfer('wifi', {ssid, password}),
    authorizeOwner: async (uid, idToken) => writeTransfer('owner', {uid, idToken}),
    disconnect: async () => { subscriptions.forEach(subscription => subscription.remove()); await discovered.cancelConnection(); },
  };
}
