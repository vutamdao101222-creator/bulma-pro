#pragma once

#include <Arduino.h>
#include <WiFi.h>
#include "device_storage.h"

class WifiManager {
public:
    void begin(DeviceStorage &storage);
    void loop();
    bool connected() const { return WiFi.status() == WL_CONNECTED; }
    bool configured() const { return ssid_.length() > 0; }
    int rssi() const { return connected() ? WiFi.RSSI() : -127; }
    void setCredentials(const String &ssid, const String &password);
    void resetCredentials();

private:
    DeviceStorage *storage_ = nullptr;
    String ssid_, password_;
    unsigned long nextAttempt_ = 0;
    uint32_t backoffMs_ = 5000;
    bool started_ = false;
};
