import {
  get,
  onValue,
  push,
  ref,
  serverTimestamp,
  update,
} from '@react-native-firebase/database';
import {auth, database} from '../../firebase';

const databaseRestUrl = 'https://lumias-app-default-rtdb.firebaseio.com';

export type LumiasDevice = {
  id: string;
  name: string;
  model: string;
  kind: 'air' | 'dry' | 'other';
  online: boolean;
  power: boolean;
  /** An absent status.power must not confirm a command just because the unit is online. */
  powerReported?: boolean;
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
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined;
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
  const model = String(meta.model ?? status.model ?? raw.model ?? 'Lumias device');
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
    powerReported: typeof status.power === 'boolean',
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

  let ids: string[] = [];
  let live = true;
  let initialized = false;
  const emit = () => {
    if (live) onDevices(ids.flatMap(id => {
      const device = devices.get(id);
      return device ? [device] : [];
    }));
  };
  const sameFields = (a: LumiasDevice, b: LumiasDevice) =>
    (Object.keys(b) as (keyof LumiasDevice)[]).every(key => Object.is(a[key], b[key]));

  const unsubscribeLinks = onValue(
    linkRef,
    snapshot => {
      if (!live) return;
      const links = asRecord(snapshot.val());
      const updated = Object.keys(links).filter(id => links[id] !== null && links[id] !== false);
      if (initialized && updated.length === ids.length && updated.every((id, i) => id === ids[i] && deviceUnsubscribers.has(id))) return;
      initialized = true;
      ids = updated;
      const allowed = new Set(ids);
      let removed = false;
      deviceUnsubscribers.forEach((unsubscribe, id) => {
        if (!allowed.has(id)) {
          deviceUnsubscribers.delete(id);
          unsubscribe();
          if (devices.delete(id)) removed = true;
        }
      });
      if (removed || !ids.length || !devices.size || ids.every(id => deviceUnsubscribers.has(id))) emit();

      for (const deviceId of ids) {
        if (deviceUnsubscribers.has(deviceId)) continue;
        // Do not subscribe to command history. Keep both legacy flat metadata fields.
        const fields = ['meta', 'name', 'model', 'status', 'telemetry'] as const;
        const values: UnknownRecord = {};
        const received = new Set<string>();
        const unsubs: Array<() => void> = [];
        const dispose = () => unsubs.forEach(stop => stop());
        deviceUnsubscribers.set(deviceId, dispose);
        const active = () => live && deviceUnsubscribers.get(deviceId) === dispose;
        for (const field of fields) {
          unsubs.push(onValue(
            ref(database, `devices/${deviceId}/${field}`),
            snap => {
              if (!active()) return;
              values[field] = snap.val();
              received.add(field);
              if (received.size < fields.length) return;
              if (fields.every(key => values[key] == null)) {
                if (devices.delete(deviceId)) emit();
                return;
              }
              const next = mapDevice(deviceId, values);
              const previous = devices.get(deviceId);
              if (previous && sameFields(previous, next)) return;
              devices.set(deviceId, next);
              emit();
            },
            error => {
              if (!active()) return;
              deviceUnsubscribers.delete(deviceId);
              dispose();
              if (devices.delete(deviceId)) emit();
              onError(error);
            },
          ));
        }
      }
    },
    error => {
      if (!live) return;
      ids = [];
      deviceUnsubscribers.forEach(unsubscribe => unsubscribe());
      deviceUnsubscribers.clear();
      devices.clear();
      emit();
      onError(error);
    },
  );

  return () => {
    live = false;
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

export async function sendDeviceCommand(uid: string, deviceId: string, type: string, value: unknown, signal?: AbortSignal) {
  const currentUser = auth.currentUser;
  if (!currentUser) throw new Error('AUTH_REQUIRED');

  if (currentUser.uid !== uid) throw new Error('AUTH_USER_CHANGED');
  if (typeof value === 'number' && !Number.isFinite(value)) throw new Error('INVALID_COMMAND_NUMBER');
  const commandRef = push(ref(database, `devices/${deviceId}/commands`));
  if (!commandRef.key) throw new Error('COMMAND_ID_FAILED');

  const idToken = await currentUser.getIdToken();
  if (signal?.aborted) throw new Error('COMMAND_CANCELLED');
  if (auth.currentUser?.uid !== uid) throw new Error('AUTH_USER_CHANGED');
  const commandUrl = `${databaseRestUrl}/devices/${encodeURIComponent(deviceId)}/commands/${encodeURIComponent(commandRef.key)}.json?auth=${encodeURIComponent(idToken)}`;
  const response = await fetch(commandUrl, {
    method: 'PUT',
    signal,
    headers: {'content-type': 'application/json'},
    body: JSON.stringify({
      type,
      value,
      requestedBy: uid,
      requestedAt: {'.sv': 'timestamp'},
      status: 'pending',
    }),
  });

  if (!response.ok) {
    const details = (await response.text()).slice(0, 180);
    throw new Error(`COMMAND_WRITE_${response.status}${details ? `: ${details}` : ''}`);
  }

  return commandRef.key;
}
