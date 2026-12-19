#pragma once

#include <Arduino.h>
#include "device_identity.h"
#include "device_storage.h"

struct DeviceAuthMaterial {
    String customToken;
    String refreshToken;
    bool valid = false;
};

class FirebaseAuthManager {
public:
    bool loadRefreshToken(DeviceStorage &storage, DeviceAuthMaterial &out) const;
    bool selfRegister(const String &endpoint, DeviceIdentity &identity, const String &challengeId,
                      const String &challenge, const String &uid, DeviceAuthMaterial &out) const;
    bool saveRefreshToken(DeviceStorage &storage, const String &refreshToken) const;
    void clear(DeviceStorage &storage) const;
};
