const path = require('path');

module.exports = {
  dependencies: {
    'react-native-webview': {
      root: path.join(__dirname, 'node_modules/react-native-webview'),
      platforms: {
        android: {
          sourceDir: path.join(__dirname, 'node_modules/react-native-webview/android'),
        },
      },
    },
  },
};
