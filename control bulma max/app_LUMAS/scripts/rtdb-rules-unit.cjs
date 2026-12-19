const fs = require('fs');
const path = require('path');
const {initializeTestEnvironment, assertFails, assertSucceeds} = require('@firebase/rules-unit-testing');
const {ref, set, get, update} = require('firebase/database');

const rules = fs.readFileSync(path.resolve(__dirname, '../../firebase/database.rules.rtdb-only-mvp.json'), 'utf8');
let env;

(async () => {
  env = await initializeTestEnvironment({
    projectId: 'lumias-app-emulator',
    database: {host: '127.0.0.1', port: 9000, rules},
  });
  try {
    const deviceId = `unit-${Date.now()}`;
    const deviceUid = `esp-${Date.now()}`;
    const ownerId = `owner-${Date.now()}`;
    const strangerId = `stranger-${Date.now()}`;
    const deviceDb = env.authenticatedContext(deviceUid, {firebase: {sign_in_provider: 'anonymous'}}).database();
    const ownerDb = env.authenticatedContext(ownerId).database();
    const strangerDb = env.authenticatedContext(strangerId).database();

    await assertSucceeds(set(ref(deviceDb, `devices/${deviceId}/info`), {
      deviceId, model: 'bulma-max', name: 'Lumias Bulma Max', deviceAuthUid: deviceUid,
    }));
    await assertSucceeds(get(ref(ownerDb, `devices/${deviceId}/info`)));
    await assertSucceeds(update(ref(ownerDb, `devices/${deviceId}/info`), {
      ownerUid: ownerId, ownershipState: 'claimed',
    }));
    await assertFails(update(ref(strangerDb, `devices/${deviceId}/info`), {ownerUid: strangerId}));
    await assertSucceeds(set(ref(ownerDb, `devices/${deviceId}/members/${ownerId}`), {role: 'owner', linkedAt: Date.now()}));
    await assertSucceeds(set(ref(ownerDb, `users/${ownerId}/devices/${deviceId}`), {deviceId, linkedAt: Date.now(), role: 'owner'}));
    await assertSucceeds(get(ref(ownerDb, `devices/${deviceId}/info`)));
    await assertFails(get(ref(strangerDb, `devices/${deviceId}/info`)));
    await assertFails(set(ref(strangerDb, `devices/${deviceId}/members/${strangerId}`), {role: 'owner', linkedAt: Date.now()}));
    await assertSucceeds(set(ref(deviceDb, `devices/${deviceId}/connection`), {online: true, lastSeen: Date.now()}));
    await assertFails(set(ref(strangerDb, `devices/${deviceId}/connection`), {online: false, lastSeen: Date.now()}));
    await assertSucceeds(update(ref(ownerDb), {
      [`users/${ownerId}/devices/${deviceId}`]: null,
      [`devices/${deviceId}/members/${ownerId}`]: null,
    }));
    await assertSucceeds(get(ref(ownerDb, `devices/${deviceId}/info`)));
    await assertFails(get(ref(strangerDb, `devices/${deviceId}/info`)));
    console.log('RTDB device registration, owner/member access, and unlink rules passed');
  } finally {
    await env.cleanup();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
