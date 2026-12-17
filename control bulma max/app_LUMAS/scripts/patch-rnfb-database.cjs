const fs = require('fs');
const path = require('path');

const target = path.join(
  __dirname,
  '..',
  'node_modules',
  '@react-native-firebase',
  'database',
  'android',
  'src',
  'reactnative',
  'java',
  'io',
  'invertase',
  'firebase',
  'database',
  'ReactNativeFirebaseDatabaseCommon.java',
);

if (!fs.existsSync(target)) process.exit(0);

const source = fs.readFileSync(target, 'utf8');
const broken = `    UniversalDatabaseException databaseException = (UniversalDatabaseException) exception;
    rejectPromiseWithCodeAndMessage(
        promise, databaseException.getCode(), databaseException.getMessage());`;
const fixed = `    // Firebase Android can return a plain DatabaseException when rules reject a write.
    // Never let an error cast on the executor thread terminate the application.
    if (exception instanceof UniversalDatabaseException) {
      UniversalDatabaseException databaseException = (UniversalDatabaseException) exception;
      rejectPromiseWithCodeAndMessage(
          promise, databaseException.getCode(), databaseException.getMessage());
      return;
    }

    String message = exception == null ? "Unknown Realtime Database error" : exception.getMessage();
    rejectPromiseWithCodeAndMessage(promise, "database_error", message);`;

if (source.includes(fixed)) process.exit(0);
if (!source.includes(broken)) {
  console.warn('[LUMIAS] RNFB database error handler was not patched; source may have changed.');
  process.exit(0);
}

fs.writeFileSync(target, source.replace(broken, fixed));
console.log('[LUMIAS] Patched RNFB database error handling.');
