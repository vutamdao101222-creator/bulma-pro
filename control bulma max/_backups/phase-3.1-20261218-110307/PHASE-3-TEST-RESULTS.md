# Phase 3 test results

## Executed

- `firebase/functions`: `npm run test:all` — PASS. Existing owner/member/device rules and Phase 1/2 service tests pass.
- Self-registration service tests — PASS: P-256 challenge signature, raw public-key conversion, atomic first claim, challenge replay rejection, duplicate registry rejection and five-attempt rate limit.
- PlatformIO `esp32dev`: `pio run` with FirebaseClient 2.2.13 and ArduinoJson 7.4.3 — PASS.
- UART source hash before edits: `uart_protocol.cpp` `CE359FAF911207684112B1875F56A793BC129F9505FAC9B2081DB01A81E4DA23`; `uart_protocol.h` `54BDCE4D71434B68AAB8839F688A6EB749969EB5BBF3B9B5E8490401C7CAEB44`.

## Not executed

No ESP32 was connected or flashed. Therefore physical NVS power-loss, Wi-Fi reconnection, TLS handshake, Firebase SSE behavior, RAM high-water mark on hardware, BLE/SoftAP pairing, and UART electrical tests are NOT PASS. Emulator tests do not prove those cases.

The build reports 54,800 bytes static RAM (16.7% of 327,680 bytes) and 1,183,197 bytes app flash (90.3% of the 1,310,720-byte partition), after enabling the built-in CA bundle for secure RTDB TLS. The application partition is now very tight for later BLE/SoftAP/Local API work and must be reviewed before Phase 4.
