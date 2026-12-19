# Production security gates

Phase 3 deliberately does not burn eFuses, disable JTAG/UART download, enable anti-rollback, or flash a production key. The current ESP32 Dev Module build uses development TLS behavior only when explicitly configured and has no production Firebase URL by default.

Before mass production, approve and test:

- Secure Boot V2 and signed OTA images.
- Flash Encryption and NVS Encryption key handling.
- JTAG/UART download restrictions and recovery policy.
- Anti-rollback and signed partition table.
- A CA bundle for Firebase/Functions; production must not use `setInsecure()`.
- Physical pairing UX and protection against an attacker observing the pairing proof.

Self-registration is intentionally TOFU, not a proof of manufacturing origin. If origin attestation is required later, it must be introduced as a separately approved hardware-backed design.
