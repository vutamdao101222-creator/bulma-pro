module.exports = {
  moduleNameMapper: {
    '^react-native-webview$': '<rootDir>/__mocks__/react-native-webview.js',
    '^lucide-react-native$': '<rootDir>/__mocks__/lucide-react-native.js',
    '^@react-native-firebase/functions$': '<rootDir>/__mocks__/firebase-functions.js',
    '^react-native-ble-plx$': '<rootDir>/__mocks__/react-native-ble-plx.js',
    '^react-native-zeroconf$': '<rootDir>/__mocks__/react-native-zeroconf.js',
    '\\.(html)$': '<rootDir>/__mocks__/html.js',
  },
  preset: '@react-native/jest-preset',
};
