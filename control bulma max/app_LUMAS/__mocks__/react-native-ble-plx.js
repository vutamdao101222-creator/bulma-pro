class BleManager {
  state = jest.fn(async () => 'PoweredOff');
  startDeviceScan = jest.fn();
  stopDeviceScan = jest.fn();
}

module.exports = {BleManager, State: {PoweredOn: 'PoweredOn', PoweredOff: 'PoweredOff'}};
