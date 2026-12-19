#include "firebase_auth.h"
#include "firebase_config.h"
#include <ArduinoJson.h>
#include <HTTPClient.h>
#include <WiFiClient.h>
#include <WiFiClientSecure.h>

bool FirebaseAuthManager::loadRefreshToken(DeviceStorage &storage, DeviceAuthMaterial &out) const {
    out.refreshToken = storage.auth("refreshToken");
    out.valid = out.refreshToken.length() > 20;
    return out.valid;
}

bool FirebaseAuthManager::selfRegister(const String &endpoint, DeviceIdentity &identity, const String &challengeId,
                                       const String &challenge, const String &uid, DeviceAuthMaterial &out) const {
    if (endpoint.isEmpty() || challengeId.isEmpty() || challenge.isEmpty() || uid.isEmpty()) return false;
    String payload = String("LUMIAS-SELF-REGISTRATION-V1|") + challenge + "|" + identity.deviceId() + "|" + uid + "|" + identity.pairingSessionId() + "|" + identity.publicKeyFingerprint();
    String signature; if (!identity.signPayload(payload, signature)) return false;
    JsonDocument request;
    request["deviceId"] = identity.deviceId(); request["challengeId"] = challengeId;
    request["pairingSessionId"] = identity.pairingSessionId(); request["physicalProof"] = identity.physicalProof();
    request["deviceToken"] = identity.deviceToken(); request["signature"] = signature;
    String body; serializeJson(request, body);

    HTTPClient http; WiFiClient plain; WiFiClientSecure secure; bool ok = false;
    if (endpoint.startsWith("https://")) {
#if LUMIAS_FIREBASE_ALLOW_INSECURE_TLS
        secure.setInsecure();
#else
        if (String(LUMIAS_FIREBASE_ROOT_CA).isEmpty()) secure.useBuiltinCACertBundle();
        else secure.setCACert(LUMIAS_FIREBASE_ROOT_CA);
#endif
        ok = http.begin(secure, endpoint);
    } else ok = http.begin(plain, endpoint);
    if (!ok) return false;
    http.setTimeout(7000); http.addHeader("Content-Type", "application/json");
    int code = http.POST(body); String response = code > 0 ? http.getString() : ""; http.end();
    if (code < 200 || code >= 300) return false;
    JsonDocument parsed; if (deserializeJson(parsed, response)) return false;
    out.customToken = parsed["customToken"].as<String>();
    return out.customToken.length() > 100;
}

bool FirebaseAuthManager::saveRefreshToken(DeviceStorage &storage, const String &refreshToken) const {
    return refreshToken.length() > 20 && storage.putAuth("refreshToken", refreshToken);
}

void FirebaseAuthManager::clear(DeviceStorage &storage) const { storage.clearAuth(); }
