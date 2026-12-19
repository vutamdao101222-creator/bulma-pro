#pragma once

#ifndef ENABLE_CUSTOM_TOKEN
#define ENABLE_CUSTOM_TOKEN
#endif
#ifndef ENABLE_ID_TOKEN
#define ENABLE_ID_TOKEN
#endif
#ifndef ENABLE_DATABASE
#define ENABLE_DATABASE
#endif

#include <Arduino.h>
#include <WiFiClientSecure.h>
#include <FirebaseClient.h>
#include "command_manager.h"
#include "connection_manager.h"
#include "device_identity.h"
#include "device_storage.h"
#include "firebase_auth.h"
#include "wifi_manager.h"

class FirebaseTransport {
public:
    FirebaseTransport();
    bool begin(DeviceStorage &storage, DeviceIdentity &identity, WifiManager &wifi, ConnectionManager &connection);
    void requestSelfRegistration(const String &challengeId, const String &challenge, const String &uid);
    bool authenticated() const { return authenticated_; }
    bool streamActive() const { return streamActive_; }
    bool popCommand(FirebaseCommand &command) { return commandManager_.pop(command); }

private:
    DeviceStorage *storage_ = nullptr; DeviceIdentity *identity_ = nullptr; WifiManager *wifi_ = nullptr; ConnectionManager *connection_ = nullptr;
    FirebaseAuthManager authManager_; DeviceAuthMaterial authMaterial_;
    FirebaseApp app_; RealtimeDatabase database_;
    WiFiClientSecure sslClient_; WiFiClientSecure streamSslClient_;
    AsyncClientClass client_; AsyncClientClass streamClient_;
    firebase_ns::CustomToken *customAuth_ = nullptr;
    firebase_ns::IDToken *refreshAuth_ = nullptr;
    CommandManager commandManager_;
    TaskHandle_t task_ = nullptr;
    bool authenticated_ = false, streamActive_ = false, appInitialized_ = false, streamStarted_ = false;
    unsigned long lastStatusLog_ = 0;
    static FirebaseTransport *instance_;
    static void taskEntry(void *arg);
    void runTask();
    bool initializeFirebase();
    void startStream();
    void publishConnection();
    void parseStream(AsyncResult &result);
    void parseCommandJson(const String &json, const String &path);
    static void resultCallback(AsyncResult &result);
};
