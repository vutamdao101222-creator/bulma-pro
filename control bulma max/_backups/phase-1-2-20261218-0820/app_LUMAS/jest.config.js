module.exports = {
  moduleNameMapper: {
    '^react-native-webview$': '<rootDir>/__mocks__/react-native-webview.js',
    '\\.(html)$': '<rootDir>/__mocks__/html.js',
  },
  preset: '@react-native/jest-preset',
};
