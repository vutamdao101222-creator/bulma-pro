import {
  get,
  onValue,
  push,
  ref,
  runTransaction,
  set,
  update,
} from '@react-native-firebase/database';
import {auth, database} from '../../firebase';
import {canUseLocalApi, sendLocalCommand, type LocalApiSession} from './localApi';

export type CommandType = 'power' | 'mode' | 'fanLevel' | 'led' | 'childLock';
export type CommandStatus = 'pending' | 'received' | 'applied' | 'failed' | 'expired' | 'unknown';
export type DeviceMode = 0 | 1 | 2;
export type FanLevel = 1 | 2 | 3;

export type LumiasDevice = {
  id: string;
  role?: 'owner' | 'member';
  name: string;
  model: string;
  kind: 'air' | 'dry' | 'other';
  online: boolean;
  power: boolean;
  powerReported?: boolean;
  /** Firmware field is PM1.0. It must not be relabelled as PM2.5. */
  pm1_0?: number;
  temperature?: number;
  mode?: DeviceMode;
  fanLevel?: FanLevel;
  filterLife?: number;
  led?: boolean;
  childLock?: boolean;
  lastSeen?: number;
  reportedAt?: number;
  firmwareVersion?: string;
  connectionStatus?: string;
};

export type DeviceClaimInput = {
  deviceId: string;
  pairingSessionId: string;
  physicalProof: string;
  publicKey: string;
  publicKeyFingerprint: string;
  model?: string;
  firmwareVersion?: string;
};

type UnknownRecord = Record<string, unknown>;
const localSessions = new Map<string, LocalApiSession>();

const asRecord = (value: unknown): UnknownRecord =>
  value && typeof value === 'object' ? value as UnknownRecord : {};
const asNumber = (value: unknown) =>
  typeof value === 'number' && Number.isFinite(value) ? value : undefined;
const asBoolean = (value: unknown) => typeof value === 'boolean' ? value : undefined;
const asDeviceMode = (value: unknown): DeviceMode | undefined =>
  value === 0 || value === 1 || value === 2 ? value : undefined;
const asFanLevel = (value: unknown): FanLevel | undefined =>
  value === 1 || value === 2 || value === 3 ? value : undefined;

function kindFor(name: string, model: string): LumiasDevice['kind'] {
  const text = `${name} ${model}`.toLowerCase();
  if (text.includes('hút ẩm') || text.includes('dry') || text.includes('dehumid')) return 'dry';
  if (text.includes('lọc') || text.includes('air') || text.includes('bulma')) return 'air';
  return 'other';
}

/** Pure mapper exported for service tests. */
export function mapDeviceSnapshot(
  deviceId: string,
  infoValue: unknown,
  connectionValue: unknown,
  reportedValue: unknown,
): LumiasDevice | undefined {
  const info = asRecord(infoValue);
  const connection = asRecord(connectionValue);
  const reported = asRecord(reportedValue);
  if (!Object.keys(info).length && !Object.keys(connection).length && !Object.keys(reported).length) return undefined;
  const name = String(info.name ?? info.displayName ?? deviceId);
  const model = String(info.model ?? 'Lumias device');
  const power = asBoolean(reported.power);
  return {
    id: deviceId,
    name,
    model,
    kind: kindFor(name, model),
    online: connection.online === true,
    power: power ?? false,
    powerReported: power !== undefined,
    pm1_0: asNumber(reported.pm1_0),
    temperature: asNumber(reported.temperature),
    mode: asDeviceMode(reported.mode),
    fanLevel: asFanLevel(reported.fanLevel),
    filterLife: asNumber(reported.filterLife),
    led: asBoolean(reported.led),
    childLock: asBoolean(reported.childLock),
    lastSeen: asNumber(connection.lastSeen),
    reportedAt: asNumber(reported.updatedAt ?? reported.reportedAt),
    firmwareVersion: typeof info.firmwareVersion === 'string' ? info.firmwareVersion : undefined,
    connectionStatus: typeof connection.status === 'string' ? connection.status : undefined,
  };
}

function equalDevice(a: LumiasDevice, b: LumiasDevice) {
  return (Object.keys(b) as (keyof LumiasDevice)[]).every(key => Object.is(a[key], b[key]));
}

/** Reads only the current user's links and the three current device branches. */
export function subscribeToUserDevices(
  uid: string,
  onDevices: (devices: LumiasDevice[]) => void,
  onError: (error: unknown) => void,
) {
  const linkRef = ref(database, `users/${uid}/devices`);
  const unsubscribers = new Map<string, () => void>();
  const devices = new Map<string, LumiasDevice>();
  const roles = new Map<string, 'owner' | 'member'>();
  let ids: string[] = [];
  let live = true;
  const emit = () => {
    if (live) onDevices(ids.flatMap(id => devices.has(id) ? [{...devices.get(id)!, role: roles.get(id)}] : []));
  };
  const stopDevice = (deviceId: string) => {
    unsubscribers.get(deviceId)?.();
    unsubscribers.delete(deviceId);
    devices.delete(deviceId);
  };
  const listenDevice = (deviceId: string) => {
    if (unsubscribers.has(deviceId)) return;
    const fields = ['info', 'connection', 'reported'] as const;
    const values = {info: undefined as unknown, connection: undefined as unknown, reported: undefined as unknown};
    const stops: Array<() => void> = [];
    const dispose = () => stops.forEach(stop => stop());
    unsubscribers.set(deviceId, dispose);
    const active = () => live && unsubscribers.get(deviceId) === dispose;
    fields.forEach(field => {
      stops.push(onValue(
        ref(database, `devices/${deviceId}/${field}`),
        snapshot => {
          if (!active()) return;
          values[field] = snapshot.val();
          const next = mapDeviceSnapshot(deviceId, values.info, values.connection, values.reported);
          if (!next) {
            if (devices.delete(deviceId)) emit();
            return;
          }
          const previous = devices.get(deviceId);
          if (!previous || !equalDevice(previous, next)) {
            devices.set(deviceId, next);
            emit();
          }
        },
        error => {
          if (!active()) return;
          stopDevice(deviceId);
          emit();
          onError(error);
        },
      ));
    });
  };
  const stopLinks = onValue(linkRef, snapshot => {
    if (!live) return;
    const links = asRecord(snapshot.val());
    const nextIds = Object.keys(links).filter(id => links[id] !== null && links[id] !== false);
    const changed = nextIds.length !== ids.length || nextIds.some((id, index) => id !== ids[index]);
    const roleChanged = nextIds.some(id => { const role = asRecord(links[id]).role === 'owner' ? 'owner' : 'member'; return roles.get(id) !== role; });
    if (!changed && !roleChanged) return;
    const allowed = new Set(nextIds);
    [...unsubscribers.keys()].forEach(id => { if (!allowed.has(id)) stopDevice(id); });
    ids = nextIds;
    roles.clear();
    ids.forEach(id => {
      const role = asRecord(links[id]).role;
      roles.set(id, role === 'owner' ? 'owner' : 'member');
      listenDevice(id);
    });
    emit();
  }, error => {
    if (!live) return;
    ids = [];
    [...unsubscribers.keys()].forEach(stopDevice);
    emit();
    onError(error);
  });
  return () => {
    live = false;
    stopLinks();
    [...unsubscribers.keys()].forEach(stopDevice);
  };
}

function assertCommand(type: string, value: unknown): asserts type is CommandType {
  const valid = type === 'power' || type === 'led' || type === 'childLock'
    ? typeof value === 'boolean'
    : type === 'mode'
      ? value === 0 || value === 1 || value === 2
      : type === 'fanLevel'
        ? value === 1 || value === 2 || value === 3
        : false;
  if (!valid) throw new Error('INVALID_COMMAND');
}

export async function sendPowerCommand(uid: string, deviceId: string, power: boolean) {
  return sendDeviceCommand(uid, deviceId, 'power', power);
}

/** Writes the normalized command accepted by the current RTDB rules. */
export async function sendDeviceCommand(
  uid: string,
  deviceId: string,
  type: string,
  value: unknown,
  signal?: AbortSignal,
) {
  const currentUser = auth.currentUser;
  if (!currentUser) throw new Error('AUTH_REQUIRED');
  if (currentUser.uid !== uid) throw new Error('AUTH_USER_CHANGED');
  assertCommand(type, value);
  if (signal?.aborted) throw new Error('COMMAND_CANCELLED');
  const commandRef = push(ref(database, `devices/${deviceId}/commands`));
  if (!commandRef.key) throw new Error('COMMAND_ID_FAILED');
  const createdAt = Date.now();
  const expiresAt = createdAt + 30_000;
  const payload = {
    commandId: commandRef.key,
    type,
    value,
    requestedBy: uid,
    createdAt,
    expiresAt,
    status: 'pending' as CommandStatus,
    source: 'cloud',
  };
  const localSession = localSessions.get(deviceId);
  if (localSession && canUseLocalApi(localSession, deviceId)) {
    try {
      await sendLocalCommand(localSession, commandRef.key, type, value as boolean | number, expiresAt, signal);
      return commandRef.key;
    } catch {
      // A failed local request is routed to the same command ID in Firebase;
      // the device executor must deduplicate that ID if the local request was
      // accepted but its response was lost.
    }
  }
  await set(commandRef, payload);
  if (signal?.aborted) throw new Error('COMMAND_CANCELLED');
  return commandRef.key;
}

export function setLocalApiSession(session: LocalApiSession) {
  localSessions.set(session.deviceId, session);
}

export function clearLocalApiSession(deviceId: string) {
  localSessions.delete(deviceId);
}

export function subscribeToCommandStatus(
  deviceId: string,
  commandId: string,
  onStatus: (status: CommandStatus | undefined, value: UnknownRecord | null) => void,
  onError: (error: unknown) => void,
) {
  return onValue(ref(database, `devices/${deviceId}/commands/${commandId}`), snapshot => {
    const value = snapshot.val();
    const record = asRecord(value);
    const status = record.status;
    onStatus(
      status === 'pending' || status === 'received' || status === 'applied' || status === 'failed' || status === 'expired' || status === 'unknown' ? status : undefined,
      value ? record : null,
    );
  }, onError);
}

/** Device ID alone is deliberately insufficient for claiming a device. */
export async function claimDevice(input: DeviceClaimInput) {
  if (!auth.currentUser) throw new Error('AUTH_REQUIRED');
  if (!input.deviceId || !input.physicalProof) throw new Error('PAIRING_PROOF_REQUIRED');
  await linkDeviceToUser(auth.currentUser.uid, input.deviceId, input.model);
  return {data: {deviceId: input.deviceId}};
}

export async function beginDeviceSelfRegistration(input: DeviceClaimInput) {
  if (!auth.currentUser) throw new Error('AUTH_REQUIRED');
  if (!input.deviceId || !input.pairingSessionId) throw new Error('PAIRING_SESSION_REQUIRED');
  const expiresAt = Date.now() + 120_000;
  await set(ref(database, `pairingSessions/${input.pairingSessionId}`), {
    deviceId: input.deviceId,
    requestedBy: auth.currentUser.uid,
    physicalProof: input.physicalProof || null,
    publicKeyFingerprint: input.publicKeyFingerprint || null,
    state: 'pending',
    createdAt: Date.now(),
    expiresAt,
  });
  return {data: {challengeId: input.pairingSessionId, expiresAt}};
}

/**
 * RTDB-only MVP removal. This removes the user's link and membership without
 * requiring Cloud Functions. Production-grade credential revocation remains a
 * later backend responsibility.
 */
export async function removeDevice(deviceId: string) {
  if (!auth.currentUser) throw new Error('AUTH_REQUIRED');
  const uid = auth.currentUser.uid;
  await update(ref(database), {
    [`users/${uid}/devices/${deviceId}`]: null,
    [`devices/${deviceId}/members/${uid}`]: null,
  });
  return {data: {deviceId, removed: true}};
}

/**
 * RTDB-only MVP linking. The device must already exist in RTDB and the caller
 * must provide the local pairing proof. Full cryptographic claim verification
 * is intentionally deferred until a trusted backend is enabled.
 */
export async function claimDiscoveredDevice(uid: string, deviceId: string, deviceAuthUid: string, model = 'Lumias device') {
  if (!auth.currentUser) throw new Error('AUTH_REQUIRED');
  if (auth.currentUser.uid !== uid) throw new Error('AUTH_USER_CHANGED');
  if (!deviceId.trim() || !deviceAuthUid.trim()) throw new Error('DEVICE_IDENTITY_REQUIRED');
  const infoRef = ref(database, `devices/${deviceId}/info`);
  const now = Date.now();
  const claim = await runTransaction(infoRef, currentValue => {
    if (!currentValue || typeof currentValue !== 'object' || currentValue.deviceAuthUid !== deviceAuthUid) return;
    if (currentValue.ownerUid && currentValue.ownerUid !== uid) return;
    return {...currentValue, ownerUid: uid, ownershipState: 'claimed', model: currentValue.model || model, updatedAt: now};
  });
  if (!claim.committed) {
    const check = await get(infoRef);
    const info = asRecord(check.val());
    if (!check.exists()) throw new Error('DEVICE_NOT_FOUND');
    if (info.deviceAuthUid !== deviceAuthUid) throw new Error('DEVICE_IDENTITY_MISMATCH');
    if (info.ownerUid && info.ownerUid !== uid) throw new Error('DEVICE_ALREADY_CLAIMED');
    throw new Error('DEVICE_CLAIM_RETRY');
  }
  await update(ref(database), {
    [`users/${uid}/devices/${deviceId}`]: {deviceId, linkedAt: now, role: 'owner'},
    [`devices/${deviceId}/members/${uid}`]: {role: 'owner', linkedAt: now},
  });
  return {deviceId};
}

/** Manual linking only reattaches an already-owned device; first ownership requires an active BLE session. */
export async function linkDeviceToUser(uid: string, deviceId: string, model = 'Lumias device') {
  if (!auth.currentUser) throw new Error('AUTH_REQUIRED');
  if (auth.currentUser.uid !== uid) throw new Error('AUTH_USER_CHANGED');
  if (!deviceId.trim()) throw new Error('DEVICE_ID_REQUIRED');
  const infoSnapshot = await get(ref(database, `devices/${deviceId}/info`));
  if (!infoSnapshot.exists()) throw new Error('DEVICE_NOT_FOUND');
  const info = asRecord(infoSnapshot.val());
  if (info.ownerUid !== uid) throw new Error(info.ownerUid ? 'DEVICE_ALREADY_CLAIMED' : 'PAIRING_REQUIRED');
  const now = Date.now();
  await update(ref(database), {
    [`users/${uid}/devices/${deviceId}`]: {deviceId, linkedAt: now, role: 'owner'},
    [`devices/${deviceId}/members/${uid}`]: {role: 'owner', linkedAt: now},
    [`devices/${deviceId}/info/model`]: info.model || model,
  });
  return {deviceId};
}

export async function readDevice(deviceId: string) {
  const snapshot = await get(ref(database, `devices/${deviceId}`));
  return snapshot.exists() ? snapshot.val() : null;
}
