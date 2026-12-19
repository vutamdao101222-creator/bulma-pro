# Lumias Phase 3 report — Self-Provisioning

## Scope

Phase 3 now uses device self-provisioning/self-registration. Factory Provisioning, `factory_tools`, factory registration and pre-created public keys are explicitly excluded. No MQTT, production deploy, APK, UI change, device flash or UART control integration was performed.

## Files added/changed

ESP32 source `C:\Users\HLT IoT\Downloads\Lumias_UART_Monitor\Lumias_UART_Monitor`:

- Added `include/product_config.h`, `include/build_config.h`, `include/firebase_config.h`.
- Added local-only ignored `include/private_config.h` for this development board; it contains the RTDB endpoint/API key and is not part of the shared source or production firmware package.
- Added `src/device_storage.*`, `device_identity.*`, `wifi_manager.*`, `firebase_auth.*`, `firebase_transport.*`, `command_manager.*`, `connection_manager.*`.
- Replaced `src/main.cpp` with a Firebase task + isolated UART loop.
- Updated `platformio.ini` to FirebaseClient 2.2.13 and ArduinoJson 7.4.3.
- `src/uart_protocol.cpp` and `src/uart_protocol.h` were not edited.

Firebase:

- Extended `firebase/functions/src/services.js` with `beginDeviceSelfRegistration` and `selfRegisterDevice`.
- Exported the callable/HTTP functions from `firebase/functions/index.js`.
- Extended `firebase/functions/tests/services.test.js` with TOFU signature, replay, duplicate and rate-limit tests.
- No Firebase production data or rules were deployed.

## Runtime behavior

The ESP32 generates one identity and stores it in separated NVS namespaces. Wi-Fi and Firebase run outside the UART loop. FirebaseClient SSE is scoped to `/devices/{deviceId}/commands`; received JSON is validated for normalized command types, expiry and duplicate IDs and placed in a four-entry queue. Phase 3 intentionally does not call `sendControl()` or `requestStatus()` and never marks a command `applied`.

Heartbeat is 60 seconds plus jitter and writes only the connection document from the Firebase task. Shared configuration defaults are empty; this local development checkout uses the actual Firebase Realtime Database endpoint through the ignored `private_config.h`. TLS uses the ESP32 built-in CA bundle when no explicit root CA is supplied; insecure TLS remains disabled.

## Current limitation before Phase 4

The FirebaseClient API used here has no overload combining its SSE stream helper with `DatabaseOptions`; the stream callback therefore filters pending/unexpired commands locally. It does not enqueue old commands, but a reconnect can still receive the initial command map from RTDB. Before Phase 4, replace this with a query-aware SSE/REST stream or a server-side pending-command index and verify it against the Emulator.

## Next approval gate

Phase 4 may start only after a real ESP32 test confirms identity persistence, PSA signing, Wi-Fi provisioning transport, Firebase token refresh, stream reconnect, command deduplication and UART isolation. The UART files must retain the hashes above.

Phase 3.1 completed the pre-Phase-4 partition and memory review. See
`PHASE-3.1-REPORT.md` for the OTA table, linker findings and hardware-test
limitations.
