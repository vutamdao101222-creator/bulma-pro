const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {initializeTestEnvironment, assertSucceeds, assertFails} = require('@firebase/rules-unit-testing');

const rules = fs.readFileSync(path.join(__dirname, '..', '..', 'database.rules.json'), 'utf8');
const seed = JSON.parse(fs.readFileSync(path.join(__dirname, '..', '..', 'seed', 'emulator-seed.json'), 'utf8'));

let env;

async function run() {
  env = await initializeTestEnvironment({
    projectId: 'lumias-app-emulator',
    database: {rules}
  });
  await env.withSecurityRulesDisabled(async context => {
    await context.database().ref('/').set(seed);
  });

  const owner = env.authenticatedContext('user-owner-001').database();
  const member = env.authenticatedContext('user-member-002').database();
  const outsider = env.authenticatedContext('outsider-003').database();
  const device = env.authenticatedContext('device:bulma-max-001', {
    kind: 'device',
    deviceId: 'bulma-max-001'
  }).database();
  const otherDevice = env.authenticatedContext('device:bulma-max-002', {
    kind: 'device',
    deviceId: 'bulma-max-002'
  }).database();

  await assertSucceeds(owner.ref('devices/bulma-max-001/reported').once('value'));
  await assertSucceeds(member.ref('devices/bulma-max-001/reported').once('value'));
  await assertFails(outsider.ref('devices/bulma-max-001/reported').once('value'));
  await assertFails(owner.ref('deviceRegistry/bulma-max-001').once('value'));

  const command = {
    type: 'fanLevel',
    value: 3,
    requestedBy: 'user-owner-001',
    createdAt: Date.now(),
    expiresAt: Date.now() + 60_000,
    status: 'pending'
  };
  await assertSucceeds(owner.ref('devices/bulma-max-001/commands/test-command').set(command));
  await assertSucceeds(member.ref('devices/bulma-max-001/commands/member-command').set({...command, requestedBy: 'user-member-002'}));
  await assertFails(outsider.ref('devices/bulma-max-001/commands/outsider-command').set({...command, requestedBy: 'outsider-003'}));

  await assertFails(owner.ref('devices/bulma-max-001/reported/power').set(true));
  await assertSucceeds(device.ref('devices/bulma-max-001/reported').set({
    power: true, mode: 0, fanLevel: 1, led: false, childLock: false, pm1_0: 0
  }));
  await assertFails(device.ref('devices/bulma-max-002/reported').set({
    power: true, mode: 0, fanLevel: 1, led: false, childLock: false, pm1_0: 0
  }));

  await assertSucceeds(device.ref('devices/bulma-max-001/commands/test-command/status').set('applied'));
  await assertFails(device.ref('devices/bulma-max-001/commands/test-command/type').set('power'));
  await assertFails(otherDevice.ref('devices/bulma-max-001/commands/test-command/status').set('failed'));

  console.log('Rules tests passed: owner/member/device isolation and command validation.');
}

run().finally(async () => {
  if (env) await env.cleanup();
}).catch(error => {
  console.error(error);
  process.exitCode = 1;
});
