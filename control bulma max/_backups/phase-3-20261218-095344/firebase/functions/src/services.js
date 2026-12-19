const crypto = require('node:crypto');

class ServiceError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

function sha256(value) {
  return crypto.createHash('sha256').update(String(value), 'utf8').digest('hex');
}

function sameHash(value, expected) {
  if (typeof expected !== 'string') return false;
  const actualBuffer = Buffer.from(sha256(value), 'utf8');
  const expectedBuffer = Buffer.from(expected, 'utf8');
  return actualBuffer.length === expectedBuffer.length && crypto.timingSafeEqual(actualBuffer, expectedBuffer);
}

function normalizeDeviceId(value) {
  const deviceId = String(value || '').trim();
  if (!/^[a-zA-Z0-9][a-zA-Z0-9._-]{2,63}$/.test(deviceId)) {
    throw new ServiceError('invalid-argument', 'Invalid deviceId');
  }
  return deviceId;
}

function requireUid(uid) {
  if (!uid) throw new ServiceError('unauthenticated', 'Authentication is required');
  return uid;
}

function deviceUid(deviceId) {
  return `device:${deviceId}`;
}

async function ensureDeviceAuthUser(auth, uid) {
  if (!auth?.getUser || !auth?.createUser) return;
  try {
    await auth.getUser(uid);
  } catch (error) {
    if (error?.code !== 'auth/user-not-found') throw error;
    await auth.createUser({uid, disabled: false});
  }
}

function randomToken(bytes = 32) {
  return crypto.randomBytes(bytes).toString('base64url');
}

async function getDevice(db, deviceId) {
  const snapshot = await db.ref(`devices/${deviceId}`).get();
  if (!snapshot.exists()) throw new ServiceError('not-found', 'Device not found');
  return snapshot.val();
}

async function assertOwner(db, deviceId, uid) {
  const member = await db.ref(`devices/${deviceId}/members/${uid}`).get();
  if (!member.exists() || member.child('role').val() !== 'owner') {
    throw new ServiceError('permission-denied', 'Owner permission is required');
  }
}

async function assertMember(db, deviceId, uid) {
  const member = await db.ref(`devices/${deviceId}/members/${uid}`).get();
  if (!member.exists()) throw new ServiceError('permission-denied', 'Device membership is required');
  const role = member.child('role').val();
  if (role !== 'owner' && role !== 'member') {
    throw new ServiceError('permission-denied', 'Device membership is required');
  }
  return role;
}

function pairingFields(registry, sessionId, physicalProof, now) {
  if (registry.state !== 'unclaimed') throw new ServiceError('failed-precondition', 'Device is already claimed');
  if (!registry.pairingExpiresAt || registry.pairingExpiresAt <= now) {
    throw new ServiceError('deadline-exceeded', 'Pairing window has expired');
  }
  if (!sameHash(sessionId, registry.pairingSessionHash)) {
    throw new ServiceError('permission-denied', 'Invalid pairing session');
  }
  if (!sameHash(physicalProof, registry.pairingProofHash)) {
    throw new ServiceError('permission-denied', 'Physical ownership proof is invalid');
  }
}

async function claimDevice({db, uid, input, now = Date.now()}) {
  requireUid(uid);
  const deviceId = normalizeDeviceId(input?.deviceId);
  const sessionId = String(input?.pairingSessionId || '');
  const physicalProof = String(input?.physicalProof || '');
  if (!sessionId || !physicalProof) {
    throw new ServiceError('invalid-argument', 'Pairing session and physical proof are required');
  }

  const registryRef = db.ref(`deviceRegistry/${deviceId}`);
  const before = await registryRef.get();
  if (!before.exists()) throw new ServiceError('not-found', 'Device registration not found');
  pairingFields(before.val(), sessionId, physicalProof, now);

  const result = await registryRef.transaction(current => {
    // The Realtime Database emulator can invoke the first transaction pass
    // with null before it has hydrated the value read immediately above.
    // Returning the validated snapshot lets the server perform its normal
    // compare-and-swap retry without weakening the claim checks.
    if (current === null && before.exists()) current = before.val();
    if (!current) return;
    try {
      pairingFields(current, sessionId, physicalProof, now);
    } catch (_) {
      return;
    }
    return {
      ...current,
      state: 'claimed',
      ownerUid: uid,
      authUid: deviceUid(deviceId),
      authRevoked: false,
      claimedAt: now,
      pairingSessionHash: null,
      pairingProofHash: null
    };
  });
  if (!result.committed) throw new ServiceError('aborted', 'Device was claimed by another account');

  await db.ref().update({
    [`devices/${deviceId}/info/ownerUid`]: uid,
    [`devices/${deviceId}/members/${uid}`]: {role: 'owner', joinedAt: now},
    [`users/${uid}/devices/${deviceId}`]: {deviceId, role: 'owner', linkedAt: now}
  });
  return {deviceId, ownerUid: uid};
}

async function issueDeviceCustomToken({db, auth, input, now = Date.now()}) {
  const deviceId = normalizeDeviceId(input?.deviceId);
  const deviceToken = String(input?.deviceToken || '');
  if (!deviceToken) throw new ServiceError('invalid-argument', 'Device Token is required');
  const snapshot = await db.ref(`deviceRegistry/${deviceId}`).get();
  if (!snapshot.exists()) throw new ServiceError('not-found', 'Device registration not found');
  const registry = snapshot.val();
  if (registry.state !== 'claimed' || registry.authRevoked === true) {
    throw new ServiceError('permission-denied', 'Device authentication is revoked');
  }
  if (!sameHash(deviceToken, registry.tokenHash)) {
    throw new ServiceError('permission-denied', 'Invalid Device Token');
  }
  await ensureDeviceAuthUser(auth, deviceUid(deviceId));
  const customToken = await auth.createCustomToken(deviceUid(deviceId), {
    kind: 'device',
    deviceId,
    accessVersion: Number(registry.accessVersion || 1),
    issuedAt: now
  });
  return {customToken, uid: deviceUid(deviceId), expiresIn: 3600};
}

async function createDeviceInvite({db, uid, input, now = Date.now()}) {
  requireUid(uid);
  const deviceId = normalizeDeviceId(input?.deviceId);
  await assertOwner(db, deviceId, uid);
  await getDevice(db, deviceId);
  const inviteId = crypto.randomBytes(12).toString('hex');
  const inviteToken = randomToken(32);
  const expiresAt = now + 15 * 60 * 1000;
  await db.ref(`invitations/${inviteId}`).set({
    deviceId,
    createdBy: uid,
    tokenHash: sha256(inviteToken),
    status: 'active',
    createdAt: now,
    expiresAt
  });
  return {inviteId, inviteToken, deviceId, expiresAt};
}

async function acceptDeviceInvite({db, uid, input, now = Date.now()}) {
  requireUid(uid);
  const inviteId = String(input?.inviteId || '').trim();
  const inviteToken = String(input?.inviteToken || '');
  if (!inviteId || !inviteToken) throw new ServiceError('invalid-argument', 'Invite credentials are required');
  const inviteRef = db.ref(`invitations/${inviteId}`);
  const before = await inviteRef.get();
  if (!before.exists()) throw new ServiceError('not-found', 'Invite not found');
  const result = await inviteRef.transaction(current => {
    if (current === null && before.exists()) current = before.val();
    if (!current || current.status !== 'active' || current.expiresAt <= now || !sameHash(inviteToken, current.tokenHash)) return;
    return {...current, status: 'redeemed', redeemedBy: uid, redeemedAt: now};
  });
  if (!result.committed) throw new ServiceError('permission-denied', 'Invite is invalid, expired or already used');
  const invite = result.snapshot.val();
  const deviceId = normalizeDeviceId(invite.deviceId);
  await db.ref().update({
    [`devices/${deviceId}/members/${uid}`]: {role: 'member', joinedAt: now},
    [`users/${uid}/devices/${deviceId}`]: {deviceId, role: 'member', linkedAt: now}
  });
  return {deviceId, role: 'member'};
}

async function revokeMember({db, uid, input, now = Date.now()}) {
  requireUid(uid);
  const deviceId = normalizeDeviceId(input?.deviceId);
  const memberUid = String(input?.memberUid || '').trim();
  if (!memberUid || memberUid === uid) throw new ServiceError('invalid-argument', 'A different member is required');
  await assertOwner(db, deviceId, uid);
  const member = await db.ref(`devices/${deviceId}/members/${memberUid}`).get();
  if (!member.exists() || member.child('role').val() !== 'member') {
    throw new ServiceError('not-found', 'Member not found');
  }
  const registry = await db.ref(`deviceRegistry/${deviceId}`).get();
  const accessVersion = Number(registry.child('accessVersion').val() || 1) + 1;
  await db.ref().update({
    [`devices/${deviceId}/members/${memberUid}`]: null,
    [`devices/${deviceId}/accessVersion`]: accessVersion,
    [`users/${memberUid}/devices/${deviceId}`]: null,
    [`devices/${deviceId}/events/memberRevoked/${memberUid}`]: {at: now, by: uid}
  });
  return {deviceId, memberUid, accessVersion};
}

async function revokeDeviceToken({db, auth, uid, input, now = Date.now()}) {
  requireUid(uid);
  const deviceId = normalizeDeviceId(input?.deviceId);
  await assertOwner(db, deviceId, uid);
  const registryRef = db.ref(`deviceRegistry/${deviceId}`);
  const snapshot = await registryRef.get();
  const registry = snapshot.val() || {};
  const credentialVersion = Number(registry.credentialVersion || 1) + 1;
  await registryRef.update({authRevoked: true, credentialVersion, tokenRevokedAt: now});
  if (auth?.revokeRefreshTokens) {
    await auth.revokeRefreshTokens(deviceUid(deviceId));
  }
  return {deviceId, credentialVersion, revoked: true};
}

module.exports = {
  ServiceError,
  sha256,
  claimDevice,
  issueDeviceCustomToken,
  createDeviceInvite,
  acceptDeviceInvite,
  revokeMember,
  revokeDeviceToken
};
