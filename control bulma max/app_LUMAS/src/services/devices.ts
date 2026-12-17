import {
  get,
  onValue,
  push,
  ref,
  serverTimestamp,
  update,
} from '@react-native-firebase/database';
import {database} from '../../firebase';

export type LumiasDevice = {
  id: string;
  name: string;
  model: string;
  kind: 'air' | 'dry' | 'other';
  online: boolean;
  power: boolean;
  pm25?: number;
  temperature?: number;
  fanLevel?: number | string;
  filterLife?: number;
  led?: boolean;
  childLock?: boolean;
};

type UnknownRecord = Record<string, unknown>;

function asRecord(value: unknown): UnknownRecord {
  return value && typeof value === 'object' ? (value as UnknownRecord) : {};
}

function asNumber(value: unknown) {
  return typeof value === 'number' ? value : undefined;
}

function asNumberOrText(value: unknown) {
  if (typeof value === 'number') return value;
  if (typeof value === 'string' && value.trim()) return value.trim();
  return undefined;
}

function mapDevice(deviceId: string, value: unknown): LumiasDevice {
  const raw = asRecord(value);
  const meta = asRecord(raw.meta);
  const status = asRecord(raw.status);
  const telemetry = asRecord(raw.telemetry);
  const model = String(meta.model ?? status.model ?? 'Lumias device');
  const name = String(meta.name ?? raw.name ?? deviceId);
  const typeText = `${name} ${model}`.toLowerCase();
  const kind = typeText.includes('hút ẩm') || typeText.includes('dry') || typeText.includes('dehumid')
    ? 'dry'
    : typeText.includes('lọc') || typeText.includes('air') || typeText.includes('bulma')
      ? 'air'
      : 'other';
  const online = status.online === true;
  const power = typeof status.power === 'boolean' ? status.power : online;

  return {
    id: deviceId,
    name,
    model,
    kind,
    online,
    power,
    pm25: asNumber(telemetry.pm25 ?? status.pm25),
    temperature: asNumber(telemetry.temperature ?? status.temperature),
    fanLevel: asNumberOrText(
      telemetry.fanLevel
      ?? status.fanLevel
      ?? telemetry.fanSpeed
      ?? status.fanSpeed
      ?? status.speed,
    ),
    filterLife: asNumber(
      telemetry.filterLife
      ?? status.filterLife
      ?? telemetry.filter
      ?? status.filter,
    ),
    led: typeof status.led === 'boolean' ? status.led : undefined,
    childLock: typeof status.childLock === 'boolean' ? status.childLock : undefined,
  };
}

/**
 * Subscribes to the current user's device links first, then listens only to
 * the corresponding records under /devices. A global device is never shown
 * unless this user has an explicit link under /users/{uid}/devices.
 */
export function subscribeToUserDevices(
  uid: string,
  onDevices: (devices: LumiasDevice[]) => void,
  onError: (error: unknown) => void,
) {
  const linkRef = ref(database, `users/${uid}/devices`);
  const deviceUnsubscribers = new Map<string, () => void>();
  const devices = new Map<string, LumiasDevice>();

  const emit = (ids: string[]) => {
    onDevices(ids.map(id => devices.get(id)).filter(Boolean) as LumiasDevice[]);
  };

  const unsubscribeLinks = onValue(
    linkRef,
    snapshot => {
      const rawLinks = asRecord(snapshot.val());
      const ids = Object.keys(rawLinks).filter(deviceId => rawLinks[deviceId] !== null && rawLinks[deviceId] !== false);

      deviceUnsubscribers.forEach(unsubscribe => unsubscribe());
      deviceUnsubscribers.clear();
      devices.clear();
      emit(ids);

      ids.forEach(deviceId => {
        const unsubscribe = onValue(
          ref(database, `devices/${deviceId}`),
          deviceSnapshot => {
            if (deviceSnapshot.exists()) devices.set(deviceId, mapDevice(deviceId, deviceSnapshot.val()));
            else devices.delete(deviceId);
            emit(ids);
          },
          onError,
        );
        deviceUnsubscribers.set(deviceId, unsubscribe);
      });
    },
    onError,
  );

  return () => {
    unsubscribeLinks();
    deviceUnsubscribers.forEach(unsubscribe => unsubscribe());
    deviceUnsubscribers.clear();
  };
}

export async function linkDeviceToUser(uid: string, deviceId: string) {
  const normalizedId = deviceId.trim();
  if (!normalizedId) throw new Error('DEVICE_ID_REQUIRED');

  const deviceSnapshot = await get(ref(database, `devices/${normalizedId}`));
  if (!deviceSnapshot.exists()) throw new Error('DEVICE_NOT_FOUND');

  await update(ref(database, `users/${uid}/devices/${normalizedId}`), {
    deviceId: normalizedId,
    role: 'owner',
    linkedAt: serverTimestamp(),
  });
}

export async function sendPowerCommand(uid: string, deviceId: string, power: boolean) {
  return sendDeviceCommand(uid, deviceId, 'power', power);
}

export async function sendDeviceCommand(uid: string, deviceId: string, type: string, value: unknown) {
  const commandRef = push(ref(database, `devices/${deviceId}/commands`));
  if (!commandRef.key) throw new Error('COMMAND_ID_FAILED');

  await update(commandRef, {
    type,
    value,
    requestedBy: uid,
    requestedAt: serverTimestamp(),
    status: 'pending',
  });

  return commandRef.key;
}
