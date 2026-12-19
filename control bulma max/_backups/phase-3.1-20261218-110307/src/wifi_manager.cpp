#include "wifi_manager.h"
#if __has_include("private_config.h")
#include "private_config.h"
#endif

#ifndef LUMIAS_DEV_WIFI_SSID
#define LUMIAS_DEV_WIFI_SSID ""
#endif
#ifndef LUMIAS_DEV_WIFI_PASSWORD
#define LUMIAS_DEV_WIFI_PASSWORD ""
#endif

void WifiManager::begin(DeviceStorage &storage) {
    storage_ = &storage;
    ssid_ = storage.network("ssid"); password_ = storage.network("password");
    if (ssid_.isEmpty() && String(LUMIAS_DEV_WIFI_SSID).length()) {
        ssid_ = LUMIAS_DEV_WIFI_SSID; password_ = LUMIAS_DEV_WIFI_PASSWORD;
        storage.putNetwork("ssid", ssid_); storage.putNetwork("password", password_); storage.putNetwork("state", "development-configured");
    }
    WiFi.persistent(false); WiFi.mode(WIFI_STA); WiFi.setAutoReconnect(true);
    nextAttempt_ = 0; started_ = false;
}

void WifiManager::setCredentials(const String &ssid, const String &password) {
    if (!storage_) return;
    ssid_ = ssid; password_ = password;
    storage_->putNetwork("ssid", ssid_); storage_->putNetwork("password", password_); storage_->putNetwork("state", "configured");
    WiFi.disconnect(false, true); nextAttempt_ = 0; backoffMs_ = 5000; started_ = false;
}

void WifiManager::resetCredentials() {
    if (!storage_) return;
    WiFi.disconnect(true, true); storage_->clearNetwork(); ssid_ = ""; password_ = ""; started_ = false; nextAttempt_ = 0;
}

void WifiManager::loop() {
    if (!configured() || connected()) return;
    const unsigned long now = millis();
    if (now < nextAttempt_) return;
    if (!started_) {
        WiFi.mode(WIFI_STA); WiFi.begin(ssid_.c_str(), password_.c_str()); started_ = true;
        nextAttempt_ = now + 15000; return;
    }
    WiFi.disconnect(false, false); started_ = false; nextAttempt_ = now + backoffMs_ + (esp_random() % 1000);
    backoffMs_ = min<uint32_t>(backoffMs_ * 2, 120000);
}
