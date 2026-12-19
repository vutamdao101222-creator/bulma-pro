#pragma once

#include <Arduino.h>
#include "device_storage.h"
#include "device_identity.h"
#include "wifi_manager.h"

class ConnectionManager {
public:
    void begin(DeviceStorage &storage, DeviceIdentity &identity, WifiManager &wifi);
    bool due(unsigned long now) const;
    void markSent();
    String json(bool firebaseAuthenticated, bool streamActive, bool uartSeen) const;

private:
    DeviceStorage *storage_ = nullptr; DeviceIdentity *identity_ = nullptr; WifiManager *wifi_ = nullptr;
    unsigned long nextHeartbeat_ = 0;
};
