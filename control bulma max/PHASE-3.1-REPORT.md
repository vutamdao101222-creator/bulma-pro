# Lumias Phase 3.1 report — firmware memory and scalability

## Scope and safety

Phase 3.1 was limited to firmware memory/partition analysis and build-time
optimization before Phase 4. No Firebase production data or rules were
changed, no firmware was flashed, no eFuse was touched, and the UART control
logic was not changed.

The Phase 3 self-provisioning model remains unchanged. No factory provisioning
or factory tool was added.

## Board and flash configuration

PlatformIO environment: `esp32dev`, Arduino ESP32 4.0.0, Espressif 32
platform 9.0.0, 240 MHz ESP32, configured flash size 4 MB, 320 KB SRAM.
The `esp32dev` board definition is a configuration value; the physical flash
size could not be verified because no ESP32 appeared on a serial port. COM1
was a system serial port and COM5 was a Samsung phone modem.

The custom table is `partitions/ota_nofs_4MB.csv`:

| Partition | Offset | Size | Purpose |
|---|---:|---:|---|
| nvs | `0x9000` | 20 KiB | Device identity, auth, Wi-Fi and operations |
| otadata | `0xE000` | 8 KiB | OTA selection metadata |
| app0 | `0x10000` | 1,998,848 bytes (1.906 MiB) | OTA slot 0 |
| app1 | `0x200000` | 1,998,848 bytes (1.906 MiB) | OTA slot 1 |
| coredump | `0x3F0000` | 64 KiB | Crash dump reservation |

The table occupies a 4 MiB address space and has no SPIFFS/LittleFS
partition. It has no NVS-key, secure-boot, or flash-encryption partition;
those security features require a separate hardware/security rollout and were
not enabled or burned in this phase. Existing NVS offsets and size remain the
same as the previous default table, so the source change does not erase or
migrate device NVS by itself. A production partition migration still needs a
staged bootloader/OTA plan before any device is flashed.

## Build result

| Metric | Phase 3 baseline | Phase 3.1 |
|---|---:|---:|
| Firmware app image | 1,183,197 bytes | 1,183,389 bytes |
| App slot capacity | 1,310,720 bytes | 2,031,616 bytes |
| App usage | 90.3% | 58.2% |
| Static RAM | 54,800 bytes (16.7%) | 54,800 bytes (16.7%) |
| Remaining app slot | 127,523 bytes | 848,227 bytes |

The byte increase is from the diagnostic metrics added in this phase; the
usable headroom comes from the OTA partition layout, not from removing TLS or
authentication.

## Changes made

- Added the two-slot OTA/no-filesystem partition table and selected it in
  `platformio.ini`.
- Removed the unused `HTTPClient` dependency from the one-time self-registration
  path. The path now uses a small HTTPS/HTTP POST helper while retaining CA
  validation and the existing self-registration signature flow.
- Added runtime diagnostics for free heap, minimum free heap, largest free
  block, fragmentation percentage, loop stack high-water mark and Firebase
  task stack high-water mark. Diagnostics are emitted at identity startup,
  Firebase task startup and once per minute.
- Tested LTO, but did not keep it: this Arduino ESP32/toolchain combination
  has an internal `-fno-lto` linker setting and produced LTO ODR/relocation
  failures. The stable build keeps the original `-Os` and section garbage
  collection settings.

## Linker/map findings

The final map confirms the main size drivers are secure networking and the
certificate bundle. The built-in CA bundle alone is 66,137 bytes in the ELF.
The map also contains mbedTLS/PSA ECDSA/TLS symbols, Wi-Fi/LwIP, Firebase
stream/auth code and ArduinoJson. The dependency graph no longer includes
`HTTPClient`, MQTT, or `PubSubClient`; it contains FirebaseClient, ArduinoJson,
Hash, Preferences, WiFi and NetworkClientSecure.

The built-in CA bundle was retained because insecure TLS is disabled. Replacing
it with a pinned CA certificate may save flash later, but requires an explicit
certificate rotation/update policy and was not guessed or weakened here. The
active firmware source contains no `setInsecure()`, MQTT or `HTTPClient` path.

## Scalability assessment

- 4 MB flash is viable for the current Firebase/self-provisioning firmware
  with OTA: 58.2% per app slot leaves about 848 KiB per slot.
- Adding NimBLE, SoftAP, Local HTTP API, mDNS and signed OTA may fit in 4 MB,
  but the margin must be measured with a real combined feature build and
  runtime heap tests. These features were not enabled in Phase 3.1.
- An 8 MB module is the safer production target for Firebase TLS + BLE + local
  API + OTA and future diagnostics. 16 MB is only justified if the product
  will store a filesystem, assets, large logs or several rollback images.
- The 20 KiB NVS partition is adequate for the current identity/key/auth/Wi-Fi
  records, but NVS encryption keys and secure-boot/flash-encryption partitions
  require a future security partition design.

## Measurements not available yet

No physical ESP32 was connected. Therefore the following remain unmeasured:
physical flash capacity, NVS power-loss behavior, free/minimum heap during TLS
handshake and token refresh, largest-block fragmentation under streaming, task
stack watermarks on hardware, BLE+Wi-Fi coexistence, SoftAP provisioning,
local API concurrency, OTA download/rollback, and UART electrical behavior.

These are explicitly not marked PASS. The next hardware test must capture the
new `memory stage=...` lines at startup, Wi-Fi connected, TLS/authenticated,
streaming, token refresh, BLE provisioning and SoftAP.
