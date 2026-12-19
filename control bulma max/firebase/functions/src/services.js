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

function normalizePublicKey(value) {
  const publicKey = String(value || '').trim();
  if (publicKey.startsWith('P256RAW:')) {
    const encoded = publicKey.slice('P256RAW:'.length).replace(/-/g, '+').replace(/_/g, '/');
    const padded = encoded + '='.repeat((4 - encoded.length % 4) % 4);
    const raw = Buffer.from(padded, 'base64');
    if (raw.length !== 65 || raw[0] !== 0x04) throw new ServiceError('invalid-argument', 'Invalid P-256 public key');
    const algorithm = Buffer.from('301306072a8648ce3d020106082a8648ce3d030107', 'hex');
    const bitString = Buffer.concat([Buffer.from([0x03, 0x42, 0x00]), raw]);
    const der = Buffer.concat([Buffer.from([0x30, algorithm.length + bitString.length]), algorithm, bitString]);
    try { return crypto.createPublicKey({key: der, type: 'spki', format: 'der'}).export({type: 'spki', format: 'pem'}).toString(); } catch (_) { throw new ServiceError('invalid-argument', 'Invalid public key'); }
  }
  if (publicKey.length < 80 || publicKey.length > 4096 || !publicKey.includes('PUBLIC KEY')) {
    throw new ServiceError('invalid-argument', 'A PEM encoded public key is required');
  }
  try {
    return crypto.createPublicKey(publicKey).export({type: 'spki', format: 'pem'}).toString();
  } catch (_) {
    throw new ServiceError('invalid-argument', 'Invalid public key');
  }
}

function normalizeFingerprint(value) {
  const fingerprint = String(value || '').trim().toUpperCase();
  if (!/^[A-F0-9]{64}$/.test(fingerprint)) {
    throw new ServiceError('invalid-argument', 'Invalid public key fingerprint');
  }
  return fingerprint;
}

function verifyChallengeSignature(publicKeyPem, payload, signature) {
  const signatureBuffer = Buffer.from(String(signature || ''), 'base64');
  if (signatureBuffer.length < 40 || signatureBuffer.length > 128) return false;
  try {
    return crypto.verify('sha256', Buffer.from(payload, 'utf8'), {key: crypto.createPublicKey(publicKeyPem), dsaEncoding: 'ieee-p1363'}, signatureBuffer);
  } catch (_) {
    return false;
  }
}

function requireText(value, name, max = 256) {
  const result = String(value || '').trim();
  if (!result || result.length > max) throw new ServiceError('invalid-argument', `${name} is required`);
  return result;
}

function assertRegistrationRate(rate, now) {
  const windowMs = 10 * 60 * 1000;
  const maxAttempts = 5;
  if (!rate) return;
  const startedAt = Number(rate.startedAt || 0);
  const count = Number(rate.count || 0);
  if (startedAt > 0 && now - startedAt < windowMs && count >= maxAttempts) {
    throw new ServiceError('resource-exhausted', 'Registration rate limit exceeded');
  }
}

function registrationPayload({challenge, deviceId, uid, pairingSessionId, publicKeyFingerprint}) {
  return [
    'LUMIAS-SELF-REGISTRATION-V1',
    challenge,
    deviceId,
    uid,
    pairingSessionId,
    publicKeyFingerprint
  ].join('|');
}

async function beginDeviceSelfRegistration({db, uid, input, now = Date.now()}) {
  requireUid(uid);
  const deviceId = normalizeDeviceId(input?.deviceId);
  const pairingSessionId = requireText(input?.pairingSessionId, 'pairingSessionId', 128);
  const physicalProof = requireText(input?.physicalProof, 'physicalProof', 128);
  const submittedPublicKey = String(input?.publicKey || '').trim();
  const publicKey = normalizePublicKey(submittedPublicKey);
  const publicKeyFingerprint = normalizeFingerprint(input?.publicKeyFingerprint);
  if (sha256(submittedPublicKey).toUpperCase() !== publicKeyFingerprint) {
    throw new ServiceError('invalid-argument', 'Public key fingerprint does not match');
  }
  const model = requireText(input?.model || 'bulma-max', 'model', 64);
  const firmwareVersion = requireText(input?.firmwareVersion || 'unknown', 'firmwareVersion', 64);
  const registry = await db.ref(`deviceRegistry/${deviceId}`).get();
  if (registry.exists()) throw new ServiceError('already-exists', 'Device is already registered');

  const rateRef = db.ref(`registrationRate/${deviceId}/${uid}`);
  const rateSnapshot = await rateRef.get();
  assertRegistrationRate(rateSnapshot.val(), now);
  const oldRate = rateSnapshot.val();
  const rate = oldRate && now - Number(oldRate.startedAt || 0) < 10 * 60 * 1000
    ? {startedAt: oldRate.startedAt, count: Number(oldRate.count || 0) + 1}
    : {startedAt: now, count: 1};

  const challengeId = crypto.randomBytes(18).toString('hex');
  const challenge = randomToken(32);
  const expiresAt = now + 2 * 60 * 1000;
  await db.ref().update({
    [`registrationRate/${deviceId}/${uid}`]: rate,
    [`registrationChallenges/${challengeId}`]: {
      challenge,
      deviceId,
      uid,
      pairingSessionHash: sha256(pairingSessionId),
      physicalProofHash: sha256(physicalProof),
      publicKey,
      publicKeyFingerprint,
      model,
      firmwareVersion,
      status: 'pending',
      createdAt: now,
      expiresAt
    }
  });
  return {challengeId, challenge, deviceId, expiresAt, publicKeyFingerprint};
}

async function selfRegisterDevice({db, auth, input, now = Date.now()}) {
  const deviceId = normalizeDeviceId(input?.deviceId);
  const challengeId = requireText(input?.challengeId, 'challengeId', 128);
  const pairingSessionId = requireText(input?.pairingSessionId, 'pairingSessionId', 128);
  const physicalProof = requireText(input?.physicalProof, 'physicalProof', 128);
  const deviceToken = requireText(input?.deviceToken, 'deviceToken', 256);
  if (!/^[A-Fa-f0-9]{64}$/.test(deviceToken)) throw new ServiceError('invalid-argument', 'Device Token must be 256-bit hex');
  const signature = requireText(input?.signature, 'signature', 256);
  const challengeRef = db.ref(`registrationChallenges/${challengeId}`);
  const before = await challengeRef.get();
  if (!before.exists()) throw new ServiceError('not-found', 'Registration challenge not found');
  const challenge = before.val();
  if (challenge.status !== 'pending' || challenge.expiresAt <= now) {
    throw new ServiceError('deadline-exceeded', 'Registration challenge is expired or already used');
  }
  if (challenge.deviceId !== deviceId || !sameHash(pairingSessionId, challenge.pairingSessionHash) ||
      !sameHash(physicalProof, challenge.physicalProofHash)) {
    throw new ServiceError('permission-denied', 'Pairing proof is invalid');
  }
  const payload = registrationPayload({
    challenge: challenge.challenge,
    deviceId,
    uid: challenge.uid,
    pairingSessionId,
    publicKeyFingerprint: challenge.publicKeyFingerprint
  });
  if (!verifyChallengeSignature(challenge.publicKey, payload, signature)) {
    throw new ServiceError('permission-denied', 'Device signature is invalid');
  }
  const registryRef = db.ref(`deviceRegistry/${deviceId}`);
  const registryResult = await registryRef.transaction(current => {
    if (current !== null) return;
    return {
      deviceId,
      model: challenge.model,
      publicKey: challenge.publicKey,
      publicKeyFingerprint: challenge.publicKeyFingerprint,
      tokenHash: sha256(deviceToken),
      credentialVersion: 1,
      accessVersion: 1,
      manufacturingState: 'manufactured',
      ownershipState: 'claimed',
      state: 'claimed',
      manufacturedAt: now,
      claimedAt: now,
      ownerUid: challenge.uid,
      firmwareVersion: challenge.firmwareVersion,
      authUid: deviceUid(deviceId),
      authRevoked: false,
      lastAuthenticationAt: now
    };
  });
  if (!registryResult.committed) throw new ServiceError('already-exists', 'Device is already registered');

  const updates = {
    [`devices/${deviceId}/info`]: {
      deviceId,
      model: challenge.model,
      ownerUid: challenge.uid,
      firmwareVersion: challenge.firmwareVersion,
      createdAt: now
    },
    [`devices/${deviceId}/connection`]: {
      online: true,
      connectionStatus: 'authenticated',
      lastSeen: {'.sv': 'timestamp'},
      firmwareVersion: challenge.firmwareVersion
    },
    [`devices/${deviceId}/members/${challenge.uid}`]: {role: 'owner', joinedAt: now},
    [`users/${challenge.uid}/devices/${deviceId}`]: {deviceId, role: 'owner', linkedAt: now},
    [`registrationChallenges/${challengeId}/status`]: 'used',
    [`registrationChallenges/${challengeId}/usedAt`]: now
  };
  await db.ref().update(updates);
  await ensureDeviceAuthUser(auth, deviceUid(deviceId));
  const customToken = await auth.createCustomToken(deviceUid(deviceId), {
    kind: 'device', deviceId, accessVersion: 1, credentialVersion: 1, issuedAt: now
  });
  return {deviceId, uid: deviceUid(deviceId), customToken, expiresIn: 3600};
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

async function removeDevice({db, auth, uid, input, now = Date.now()}) {
  requireUid(uid);
  const deviceId = normalizeDeviceId(input?.deviceId);
  await assertOwner(db, deviceId, uid);
  const deviceSnapshot = await db.ref(`devices/${deviceId}`).get();
  if (!deviceSnapshot.exists()) throw new ServiceError('not-found', 'Device not found');
  const device = deviceSnapshot.val() || {};
  const registryRef = db.ref(`deviceRegistry/${deviceId}`);
  const registrySnapshot = await registryRef.get();
  const registry = registrySnapshot.val() || {};
  const credentialVersion = Number(registry.credentialVersion || 1) + 1;
  const updates = {
    [`deviceRegistry/${deviceId}`]: {
      ...registry,
      ownerUid: null,
      ownershipState: 'unclaimed',
      state: 'unclaimed',
      authRevoked: true,
      credentialVersion,
      accessVersion: Number(registry.accessVersion || 1) + 1,
      unclaimedAt: now,
      unclaimedBy: uid
    },
    [`devices/${deviceId}/info/ownerUid`]: null,
    [`devices/${deviceId}/members`]: null,
    [`users/${uid}/devices/${deviceId}`]: null,
    [`devices/${deviceId}/events/removed/${now}`]: {by: uid, at: now}
  };
  const members = device.members || {};
  Object.keys(members).forEach(memberUid => {
    updates[`users/${memberUid}/devices/${deviceId}`] = null;
  });
  await db.ref().update(updates);
  if (auth?.revokeRefreshTokens && registry.authUid) {
    await auth.revokeRefreshTokens(registry.authUid);
  }
  return {deviceId, removed: true, state: 'unclaimed'};
}

module.exports = {
  ServiceError,
  sha256,
  registrationPayload,
  beginDeviceSelfRegistration,
  selfRegisterDevice,
  claimDevice,
  issueDeviceCustomToken,
  createDeviceInvite,
  acceptDeviceInvite,
  revokeMember,
  revokeDeviceToken,
  removeDevice
};
