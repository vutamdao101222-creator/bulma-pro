const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {getApps, getApp, initializeApp} = require('firebase-admin/app');
const {getDatabase} = require('firebase-admin/database');
const services = require('../src/services');

process.env.GCLOUD_PROJECT = 'lumias-app-emulator';
process.env.FIREBASE_DATABASE_EMULATOR_HOST = process.env.FIREBASE_DATABASE_EMULATOR_HOST || '127.0.0.1:9000';

const app = getApps().length ? getApp() : initializeApp({
  projectId: 'lumias-app-emulator',
  databaseURL: 'http://127.0.0.1:9000?ns=lumias-app-emulator'
});
const db = getDatabase(app);
const seed = JSON.parse(fs.readFileSync(path.join(__dirname, '..', '..', 'seed', 'emulator-seed.json'), 'utf8'));
const now = 1800000000000;

const fakeAuth = {
  async createCustomToken(uid, claims) { return JSON.stringify({uid, claims}); },
  async revokeRefreshTokens(uid) { return uid; }
};

async function run() {
  await db.ref('/').set(seed);
  await db.ref('deviceRegistry/claim-test-001').set({
    state: 'unclaimed',
    tokenHash: services.sha256('device-token-claim'),
    pairingSessionHash: services.sha256('session-claim'),
    pairingProofHash: services.sha256('physical-proof-claim'),
    pairingExpiresAt: now + 60_000,
    accessVersion: 1,
    credentialVersion: 1,
    authRevoked: false
  });
  await db.ref('devices/claim-test-001').set({
    info: {deviceId: 'claim-test-001', name: 'Claim Test', model: 'nwt.airp.lusair'},
    reported: {power: false, mode: 0, fanLevel: 1, led: false, childLock: false, pm1_0: 0},
    connection: {online: false, lastSeen: now},
    members: {}
  });

  const claimed = await services.claimDevice({
    db,
    uid: 'user-owner-001',
    now,
    input: {
      deviceId: 'claim-test-001',
      pairingSessionId: 'session-claim',
      physicalProof: 'physical-proof-claim'
    }
  });
  assert.equal(claimed.ownerUid, 'user-owner-001');
  assert.equal((await db.ref('devices/claim-test-001/members/user-owner-001/role').get()).val(), 'owner');
  await assert.rejects(() => services.claimDevice({
    db,
    uid: 'user-member-002',
    now,
    input: {deviceId: 'claim-test-001', pairingSessionId: 'session-claim', physicalProof: 'physical-proof-claim'}
  }), error => error.code === 'failed-precondition');

  const invite = await services.createDeviceInvite({db, uid: 'user-owner-001', now, input: {deviceId: 'claim-test-001'}});
  const accepted = await services.acceptDeviceInvite({db, uid: 'user-member-002', now, input: invite});
  assert.deepEqual(accepted, {deviceId: 'claim-test-001', role: 'member'});
  assert.equal((await db.ref('devices/claim-test-001/members/user-member-002/role').get()).val(), 'member');
  await assert.rejects(() => services.acceptDeviceInvite({db, uid: 'outsider-003', now, input: invite}), error => error.code === 'permission-denied');

  const authResult = await services.issueDeviceCustomToken({
    db,
    auth: fakeAuth,
    now,
    input: {deviceId: 'claim-test-001', deviceToken: 'device-token-claim'}
  });
  assert.match(authResult.customToken, /device:claim-test-001/);

  await services.revokeMember({db, uid: 'user-owner-001', now, input: {deviceId: 'claim-test-001', memberUid: 'user-member-002'}});
  assert.equal((await db.ref('devices/claim-test-001/members/user-member-002').get()).exists(), false);
  await services.revokeDeviceToken({db, auth: fakeAuth, uid: 'user-owner-001', now, input: {deviceId: 'claim-test-001'}});
  await assert.rejects(() => services.issueDeviceCustomToken({
    db, auth: fakeAuth, now, input: {deviceId: 'claim-test-001', deviceToken: 'device-token-claim'}
  }), error => error.code === 'permission-denied');

  console.log('Function service tests passed: physical claim, invite, revoke member and token auth.');
}

run()
  .catch(error => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await app.delete();
  });
