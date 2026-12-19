# Phase 3 self-registration contract

Factory provisioning has been removed. A device is created only after a logged-in app starts a self-registration session.

1. The ESP32 generates and persists `deviceId`, `deviceToken`, the P-256 key pair, pairing session, physical proof, names and credential version in NVS.
2. The app reads the pairing session and physical proof through the future BLE/SoftAP pairing channel and calls `beginDeviceSelfRegistration` while authenticated.
3. Cloud Functions stores a short-lived one-use challenge bound to device ID, app UID, pairing session, proof and public-key fingerprint.
4. The ESP32 signs `LUMIAS-SELF-REGISTRATION-V1|challenge|deviceId|uid|pairingSessionId|fingerprint` with its private key.
5. The ESP32 posts the signature and token over TLS to `selfRegisterDevice`. The backend verifies P-256, rejects an existing registry, atomically creates owner/member/device data, hashes the token and returns a Firebase custom token.

The raw device token is never logged, returned to the app, or stored in Firebase. Public keys are represented in firmware as `P256RAW:<base64>` and converted to SPKI by the backend. This is TOFU with physical confirmation; it proves possession of the device during pairing but is not a factory-origin certificate.
