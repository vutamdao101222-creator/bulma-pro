# Phase 3 test results

## Executed

- `firebase/functions`: `npm run test:all` — PASS. Existing owner/member/device rules and Phase 1/2 service tests pass.
- Self-registration service tests — PASS: P-256 challenge signature, raw public-key conversion, atomic first claim, challenge replay rejection, duplicate registry rejection and five-attempt rate limit.
- PlatformIO `esp32dev`: `pio run` with FirebaseClient 2.2.13 and ArduinoJson 7.4.3 — PASS.
- UART source hash before edits: `uart_protocol.cpp` `CE359FAF911207684112B1875F56A793BC129F9505FAC9B2081DB01A81E4DA23`; `uart_protocol.h` `54BDCE4D71434B68AAB8839F688A6EB749969EB5BBF3B9B5E8490401C7CAEB44`.

## Not executed

No ESP32 was connected or flashed. Therefore physical NVS power-loss, Wi-Fi reconnection, TLS handshake, Firebase SSE behavior, RAM high-water mark on hardware, BLE/SoftAP pairing, and UART electrical tests are NOT PASS. Emulator tests do not prove those cases.

Phase 3.1 build result: 54,800 bytes static RAM (16.7% of 327,680 bytes) and 1,183,389 bytes app flash (58.2% of the 2,031,616-byte OTA app slot). The custom table keeps two OTA slots and leaves 848,227 bytes per slot. The built-in CA bundle remains enabled for secure RTDB TLS.

Phase 3.1 also removed `HTTPClient` from the dependency graph and added runtime
heap/fragmentation/stack diagnostics. LTO was tested and rejected because the
current Arduino ESP32 toolchain produced linker ODR/relocation failures.

No ESP32 was connected. Physical flash capacity and runtime memory/feature
tests are not PASS; see `PHASE-3.1-REPORT.md`.
