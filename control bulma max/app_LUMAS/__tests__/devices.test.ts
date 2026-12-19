jest.mock('../firebase', () => ({
  auth: {currentUser: null},
  database: {},
}));

jest.mock('@react-native-firebase/database', () => ({
  get: jest.fn(),
  onValue: jest.fn(),
  push: jest.fn(),
  ref: jest.fn(),
  set: jest.fn(),
  update: jest.fn(),
}));

jest.mock('@react-native-firebase/functions', () => ({
  getFunctions: jest.fn(),
  httpsCallable: jest.fn(),
}));

import {mapDeviceSnapshot} from '../src/services/devices';

test('maps only firmware PM1.0 and normalized reported fields', () => {
  const device = mapDeviceSnapshot('LUM-BM-1', {
    name: 'Lumias Bulma Max',
    model: 'bulma-max',
    firmwareVersion: '3.1.0',
  }, {
    online: true,
    lastSeen: 123,
  }, {
    power: true,
    mode: 2,
    fanLevel: 3,
    pm1_0: 12,
    led: false,
    childLock: false,
  });

  expect(device).toMatchObject({
    id: 'LUM-BM-1',
    online: true,
    power: true,
    mode: 2,
    fanLevel: 3,
    pm1_0: 12,
  });
  expect(device).not.toHaveProperty('pm25');
});

test('does not create a device from empty Firebase branches', () => {
  expect(mapDeviceSnapshot('missing', null, null, null)).toBeUndefined();
});
