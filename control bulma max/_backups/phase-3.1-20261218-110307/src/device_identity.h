#pragma once

#include <Arduino.h>
#include "device_storage.h"

enum class IdentityState : uint8_t { READY, CORRUPT };

class DeviceIdentity {
public:
    bool begin(DeviceStorage &storage);
    bool ready() const { return state_ == IdentityState::READY; }
    IdentityState state() const { return state_; }
    const String &deviceId() const { return deviceId_; }
    const String &deviceToken() const { return deviceToken_; }
    const String &privateKeyPem() const { return privateKeyPem_; }
    const String &publicKeyPem() const { return publicKeyPem_; }
    const String &publicKeyFingerprint() const { return publicKeyFingerprint_; }
    const String &bluetoothName() const { return bluetoothName_; }
    const String &softApName() const { return softApName_; }
    const String &pairingSessionId() const { return pairingSessionId_; }
    const String &physicalProof() const { return physicalProof_; }
    const String &provisioningState() const { return provisioningState_; }
    uint32_t credentialVersion() const { return credentialVersion_; }

    bool rotateDeviceToken();
    bool markRegistered();
    bool signPayload(const String &payload, String &signatureBase64) const;
    bool resetWifiIdentity();

private:
    DeviceStorage *storage_ = nullptr;
    IdentityState state_ = IdentityState::CORRUPT;
    String deviceId_, deviceToken_, privateKeyPem_, publicKeyPem_, publicKeyFingerprint_;
    String bluetoothName_, softApName_, pairingSessionId_, physicalProof_, provisioningState_;
    uint32_t credentialVersion_ = 0;

    bool generateAndPersist();
    bool loadPersisted();
    bool loadKeyPair();
};
