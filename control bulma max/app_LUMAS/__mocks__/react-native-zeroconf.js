class Zeroconf {
  subscribe = jest.fn(() => jest.fn());
  scan = jest.fn();
  stop = jest.fn();
}

module.exports = Zeroconf;
