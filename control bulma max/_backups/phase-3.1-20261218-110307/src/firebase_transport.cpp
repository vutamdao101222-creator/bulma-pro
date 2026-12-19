#include "firebase_transport.h"
#include "firebase_config.h"
#include "product_config.h"
#include <ArduinoJson.h>

FirebaseTransport *FirebaseTransport::instance_ = nullptr;

FirebaseTransport::FirebaseTransport() : client_(sslClient_), streamClient_(streamSslClient_) {}

bool FirebaseTransport::begin(DeviceStorage &storage, DeviceIdentity &identity, WifiManager &wifi, ConnectionManager &connection) {
    storage_ = &storage; identity_ = &identity; wifi_ = &wifi; connection_ = &connection; instance_ = this;
    if (String(LUMIAS_FIREBASE_DATABASE_URL).isEmpty() || String(LUMIAS_FIREBASE_API_KEY).isEmpty()) {
        Serial.println("Firebase disabled: no development endpoint configured"); return false;
    }
    xTaskCreatePinnedToCore(taskEntry, "lumias-firebase", 12288, this, 1, &task_, 0);
    return task_ != nullptr;
}

void FirebaseTransport::requestSelfRegistration(const String &challengeId, const String &challenge, const String &uid) {
    // This entry point is intentionally called by the future BLE/SoftAP provisioning layer.
    // Phase 3 keeps the transport and registration protocol ready without inventing a UI.
    if (!wifi_ || !wifi_->connected() || !identity_) return;
    if (authManager_.selfRegister(String(LUMIAS_SELF_REGISTER_URL), *identity_, challengeId, challenge, uid, authMaterial_)) {
        storage_->putAuth("pendingCustomToken", authMaterial_.customToken);
        identity_->markRegistered();
    }
}

void FirebaseTransport::taskEntry(void *arg) { static_cast<FirebaseTransport *>(arg)->runTask(); vTaskDelete(nullptr); }

void FirebaseTransport::runTask() {
    for (;;) {
        wifi_->loop();
        if (!wifi_->connected()) { vTaskDelay(pdMS_TO_TICKS(500)); continue; }
        if (!appInitialized_ && !initializeFirebase()) { vTaskDelay(pdMS_TO_TICKS(5000 + (esp_random() % 3000))); continue; }
        app_.loop();
        if (app_.ready()) {
            authenticated_ = true;
            if (!streamStarted_) startStream();
            if (connection_->due(millis())) { publishConnection(); connection_->markSent(); }
        }
        vTaskDelay(pdMS_TO_TICKS(10));
    }
}

bool FirebaseTransport::initializeFirebase() {
    if (appInitialized_) return true;
    authManager_.loadRefreshToken(*storage_, authMaterial_);
    String pending = storage_->auth("pendingCustomToken");
    if (pending.length() > 100) { authMaterial_.customToken = pending; authMaterial_.valid = true; }
    if (!authMaterial_.valid && authMaterial_.customToken.length() < 100) return false;
#if LUMIAS_FIREBASE_ALLOW_INSECURE_TLS
    sslClient_.setInsecure(); streamSslClient_.setInsecure();
#else
    if (String(LUMIAS_FIREBASE_ROOT_CA).isEmpty()) {
        sslClient_.useBuiltinCACertBundle(); streamSslClient_.useBuiltinCACertBundle();
    } else {
        sslClient_.setCACert(LUMIAS_FIREBASE_ROOT_CA); streamSslClient_.setCACert(LUMIAS_FIREBASE_ROOT_CA);
    }
#endif
    sslClient_.setConnectionTimeout(1000); sslClient_.setHandshakeTimeout(5);
    streamSslClient_.setConnectionTimeout(1000); streamSslClient_.setHandshakeTimeout(5);
    if (authMaterial_.customToken.length() > 100) {
        customAuth_ = new firebase_ns::CustomToken(String(LUMIAS_FIREBASE_API_KEY), authMaterial_.customToken, 3600);
        initializeApp(client_, app_, getAuth(*customAuth_), resultCallback, "lumias-auth");
    } else {
        refreshAuth_ = new firebase_ns::IDToken(String(LUMIAS_FIREBASE_API_KEY), "", 3600, authMaterial_.refreshToken);
        initializeApp(client_, app_, getAuth(*refreshAuth_), resultCallback, "lumias-refresh");
    }
    app_.getApp<RealtimeDatabase>(database_); database_.url(String(LUMIAS_FIREBASE_DATABASE_URL));
    database_.setSSEFilters("get,put,patch,keep-alive,cancel,auth_revoked");
    appInitialized_ = true;
    storage_->clearOperation("registrationError");
    return true;
}

void FirebaseTransport::startStream() {
    if (streamStarted_) return;
    String path = String("/devices/") + identity_->deviceId() + "/commands";
    database_.get(streamClient_, path, resultCallback, true, "device-command-stream");
    streamStarted_ = true; streamActive_ = true;
}

void FirebaseTransport::publishConnection() {
    String path = String("/devices/") + identity_->deviceId() + "/connection";
    database_.update<object_t>(client_, path, object_t(connection_->json(authenticated_, streamActive_, true)));
}

void FirebaseTransport::resultCallback(AsyncResult &result) {
    if (instance_) instance_->parseStream(result);
}

void FirebaseTransport::parseStream(AsyncResult &result) {
    if (result.isError()) {
        streamActive_ = false;
        String msg = result.error().message();
        storage_->putOperation("lastFirebaseError", msg.substring(0, 160));
        if (msg.indexOf("auth") >= 0 || msg.indexOf("token") >= 0) { authenticated_ = false; streamStarted_ = false; }
        return;
    }
    if (!result.available()) return;
    RealtimeDatabaseResult &stream = result.to<RealtimeDatabaseResult>();
    if (!stream.isStream()) return;
    streamActive_ = true;
    parseCommandJson(String(stream.to<const char *>()), stream.dataPath());
}

void FirebaseTransport::parseCommandJson(const String &json, const String &path) {
    if (json.isEmpty() || json == "null") return;
    JsonDocument doc; if (deserializeJson(doc, json)) return;
    auto parseOne = [&](JsonObject obj, const String &fallbackId) {
        FirebaseCommand command; command.commandId = obj["commandId"] | fallbackId; command.type = obj["type"] | "";
        if (obj["value"].is<bool>()) command.value = obj["value"].as<bool>() ? "true" : "false"; else command.value = String(obj["value"] | "");
        command.requestedBy = obj["requestedBy"] | ""; command.createdAt = obj["createdAt"] | 0LL; command.expiresAt = obj["expiresAt"] | 0LL;
        String status = obj["status"] | "unknown"; command.status = status == "pending" ? FirebaseCommandStatus::PENDING : FirebaseCommandStatus::UNKNOWN;
        if (commandManager_.accept(command, millis())) Serial.println("Firebase command validated and queued (UART untouched)");
    };
    if (doc.is<JsonObject>() && doc["type"].is<const char *>()) parseOne(doc.as<JsonObject>(), path.substring(path.lastIndexOf('/') + 1));
    else if (doc.is<JsonObject>()) for (JsonPair kv : doc.as<JsonObject>()) if (kv.value().is<JsonObject>()) parseOne(kv.value().as<JsonObject>(), kv.key().c_str());
}
