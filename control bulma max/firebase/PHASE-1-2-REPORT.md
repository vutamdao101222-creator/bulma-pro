# Lumias Phase 1–2 implementation report

## Scope completed

- Firebase Realtime Database schema and Security Rules.
- Local Database/Auth Emulator configuration.
- Synthetic seed data for two users and two devices.
- Rule tests for owner, member, outsider and device identities.
- Cloud Functions service layer for physical claim, device custom-token issuance, invite creation/redemption, member revocation and device-token revocation.
- No production deploy.
- No production data mutation.
- No ESP32 or React Native UI changes.
- No changes to `uart_protocol.cpp` or `uart_protocol.h`.

## Commands

From `firebase/functions`:

```powershell
npm test
npm run test:rules
```

The tests start only local Firebase emulators. The project identifier is `lumias-app-emulator`.

## Security boundary

`deviceRegistry` is server-only. Device claim requires both a short-lived pairing session and a physical ownership proof. A Device ID alone cannot claim a device.

The physical proof is an integration contract for Phase 3: the ESP32 must produce it only during its authenticated BLE/SoftAP pairing window after physical confirmation.

## Next phase

Phase 3 must implement the ESP32 identity/NVS/Firebase authentication layer. It must not alter the UART protocol implementation.
