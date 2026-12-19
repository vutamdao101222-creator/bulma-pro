# Device identity

`src/device_identity.cpp` uses ESP32 PSA Crypto to generate a P-256 key pair and `esp_fill_random` for the 128-bit device ID, 256-bit device token, pairing session and physical proof. Identity is written to the `lumias_id` NVS namespace and the `complete` marker is written last. A partial/corrupt record stops boot rather than generating a replacement identity.

Persistent groups:

- `lumias_id`: device ID, raw private/public key material, fingerprint, model, names, pairing data, provisioning state and credential version.
- `lumias_auth`: Firebase refresh token and pending custom token.
- `lumias_net`: Wi-Fi credentials only.
- `lumias_ops`: runtime recovery/error markers.

The private key and device token are not printed. The current `esp32dev` target is a classic ESP32 without a secure element; NVS protection is therefore not equivalent to a non-extractable hardware key. Secure Boot, Flash Encryption and NVS Encryption remain a production approval item and no eFuse is changed in Phase 3.
