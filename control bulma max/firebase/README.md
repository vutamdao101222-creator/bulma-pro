# Lumias Firebase Phase 1–2

This directory is local-only infrastructure for the direct Firebase Realtime Database architecture.

It does not deploy anything. The default Firebase project is `lumias-app-emulator`; production is not selected by the checked-in configuration.

## Phase 1

- `database.rules.json`: owner/member/device rules and command validation.
- `seed/emulator-seed.json`: two synthetic users and two synthetic devices.
- `functions/tests/rules.test.js`: Emulator Rules tests.

## Phase 2

- `functions/src/services.js`: claim, device custom token, invite, member revoke and token revoke logic.
- `functions/index.js`: callable/HTTP Cloud Functions wrappers.
- `functions/tests/services.test.js`: local service tests against the Realtime Database Emulator.

The physical pairing proof is intentionally required by `claimDevice`. Phase 3 will have the ESP32 generate and expose the short-lived proof through the authenticated BLE/SoftAP pairing window. A device ID alone is never sufficient for ownership.

## Run locally

```powershell
cd firebase/functions
npm install
npm run test:all
```

The Rules test starts the Realtime Database and Auth emulators through `firebase emulators:exec`. No production deployment is performed.
