#include "connection_manager.h"
#include "product_config.h"

void ConnectionManager::begin(DeviceStorage &storage, DeviceIdentity &identity, WifiManager &wifi) {
    storage_ = &storage; identity_ = &identity; wifi_ = &wifi;
    nextHeartbeat_ = millis() + 5000 + (esp_random() % 10000);
}

bool ConnectionManager::due(unsigned long now) const { return now >= nextHeartbeat_; }

void ConnectionManager::markSent() { nextHeartbeat_ = millis() + 60000 + (esp_random() % 10000); }

String ConnectionManager::json(bool firebaseAuthenticated, bool streamActive, bool uartSeen) const {
    String out = "{\"online\":true,\"lastSeen\":{\".sv\":\"timestamp\"},\"wifiRssi\":";
    out += wifi_->rssi(); out += ",\"firmwareVersion\":\""; out += LUMIAS_FIRMWARE_VERSION;
    out += "\",\"lastUartAt\":"; out += uartSeen ? String(millis()) : "null";
    out += ",\"connectionStatus\":\""; out += firebaseAuthenticated ? (streamActive ? "streaming" : "authenticated") : "wifi"; out += "\"}";
    return out;
}
