const React = require('react');

const Icon = () => React.createElement('View', null);

module.exports = new Proxy({}, {
  get: (_target, property) => property === '__esModule' ? true : Icon,
});
