const fs = require('fs');
const path = require('path');

const generatedFile = path.resolve(
  __dirname,
  '../node_modules/react-native-zeroconf/android/generated/jni/RNZeroconfSpec-generated.cpp',
);

if (!fs.existsSync(generatedFile)) process.exit(0);

let source = fs.readFileSync(generatedFile, 'utf8');
source = source.replaceAll(', args, count, cachedMethodId);', ', args, count);');
source = source.replaceAll(
  'static jmethodID cachedMethodId = nullptr;',
  '[[maybe_unused]] static jmethodID cachedMethodId = nullptr;',
);
fs.writeFileSync(generatedFile, source, 'utf8');
