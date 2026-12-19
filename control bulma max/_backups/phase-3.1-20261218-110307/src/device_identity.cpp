#include "device_identity.h"
#include "product_config.h"
#include <base64.h>
#include <esp_system.h>
#include <psa/crypto.h>
#include <SHA2Builder.h>

namespace {
String randomHex(size_t bytes) {
    uint8_t raw[32] = {};
    if (bytes > sizeof(raw)) bytes = sizeof(raw);
    esp_fill_random(raw, bytes);
    String out;
    static const char hex[] = "0123456789ABCDEF";
    for (size_t i = 0; i < bytes; ++i) { out += hex[raw[i] >> 4]; out += hex[raw[i] & 0x0F]; }
    return out;
}

bool generateRawKeys(String &privateKey, String &publicKey) {
    if (psa_crypto_init() != PSA_SUCCESS) return false;
    psa_key_attributes_t attributes = PSA_KEY_ATTRIBUTES_INIT;
    psa_set_key_type(&attributes, PSA_KEY_TYPE_ECC_KEY_PAIR(PSA_ECC_FAMILY_SECP_R1));
    psa_set_key_bits(&attributes, 256);
    psa_set_key_usage_flags(&attributes, PSA_KEY_USAGE_SIGN_HASH | PSA_KEY_USAGE_EXPORT);
    psa_set_key_algorithm(&attributes, PSA_ALG_ECDSA(PSA_ALG_SHA_256));
    mbedtls_svc_key_id_t key = 0;
    bool ok = psa_generate_key(&attributes, &key) == PSA_SUCCESS;
    uint8_t privateRaw[64] = {}, publicRaw[80] = {}; size_t privateLen = 0, publicLen = 0;
    ok = ok && psa_export_key(key, privateRaw, sizeof(privateRaw), &privateLen) == PSA_SUCCESS;
    ok = ok && psa_export_public_key(key, publicRaw, sizeof(publicRaw), &publicLen) == PSA_SUCCESS;
    if (key) psa_destroy_key(key);
    psa_reset_key_attributes(&attributes);
    if (!ok) return false;
    privateKey = base64::encode(privateRaw, privateLen);
    publicKey = String("P256RAW:") + base64::encode(publicRaw, publicLen);
    return true;
}

String fingerprint(const String &pem) {
    SHA256Builder sha; sha.begin(); sha.add(reinterpret_cast<const uint8_t *>(pem.c_str()), pem.length()); sha.calculate(); return sha.toString();
}
}

bool DeviceIdentity::begin(DeviceStorage &storage) {
    storage_ = &storage;
    if (!storage.identityComplete()) {
        if (!generateAndPersist()) { state_ = IdentityState::CORRUPT; return false; }
    } else if (!loadPersisted()) {
        state_ = IdentityState::CORRUPT;
        return false; // never silently replace a registered identity
    }
    state_ = IdentityState::READY;
    return true;
}

bool DeviceIdentity::generateAndPersist() {
    deviceId_ = String(LUMIAS_DEVICE_ID_PREFIX) + randomHex(16);
    deviceToken_ = randomHex(32);
    pairingSessionId_ = randomHex(16);
    physicalProof_ = randomHex(8);
    privateKeyPem_.reserve(128); publicKeyPem_.reserve(128);
    if (!generateRawKeys(privateKeyPem_, publicKeyPem_)) return false;
    publicKeyFingerprint_ = fingerprint(publicKeyPem_);
    bluetoothName_ = String("Lumias-") + deviceId_.substring(strlen(LUMIAS_DEVICE_ID_PREFIX));
    softApName_ = String("lumias.bulma.max-") + deviceId_.substring(strlen(LUMIAS_DEVICE_ID_PREFIX), strlen(LUMIAS_DEVICE_ID_PREFIX) + 6);
    provisioningState_ = "unregistered";
    credentialVersion_ = 1;
    if (!storage_->putIdentity("deviceId", deviceId_) || !storage_->putIdentity("deviceToken", deviceToken_) ||
        !storage_->putIdentity("privateKey", privateKeyPem_) || !storage_->putIdentity("publicKey", publicKeyPem_) ||
        !storage_->putIdentity("fingerprint", publicKeyFingerprint_) || !storage_->putIdentity("bluetooth", bluetoothName_) ||
        !storage_->putIdentity("softap", softApName_) || !storage_->putIdentity("pairingSession", pairingSessionId_) ||
        !storage_->putIdentity("physicalProof", physicalProof_) || !storage_->putIdentity("model", LUMIAS_MODEL_NAME) ||
        !storage_->putIdentity("provisioning", provisioningState_) || !storage_->putIdentity("credentialVersion", String(credentialVersion_))) return false;
    return storage_->markIdentityComplete(true);
}

bool DeviceIdentity::loadPersisted() {
    deviceId_ = storage_->identity("deviceId"); deviceToken_ = storage_->identity("deviceToken");
    privateKeyPem_ = storage_->identity("privateKey"); publicKeyPem_ = storage_->identity("publicKey");
    publicKeyFingerprint_ = storage_->identity("fingerprint"); bluetoothName_ = storage_->identity("bluetooth");
    softApName_ = storage_->identity("softap"); pairingSessionId_ = storage_->identity("pairingSession");
    physicalProof_ = storage_->identity("physicalProof"); provisioningState_ = storage_->identity("provisioning", "unregistered");
    credentialVersion_ = storage_->identity("credentialVersion", "1").toInt();
    return deviceId_.length() >= 32 && deviceToken_.length() >= 64 && privateKeyPem_.length() >= 40 && publicKeyPem_.startsWith("P256RAW:") &&
           publicKeyFingerprint_.length() == 64 && pairingSessionId_.length() >= 32 && physicalProof_.length() >= 8 && loadKeyPair();
}

bool DeviceIdentity::loadKeyPair() {
    String privateRaw = base64::decode(privateKeyPem_); String publicRaw = base64::decode(publicKeyPem_.substring(8));
    return privateRaw.length() >= 32 && publicRaw.length() == 65 && static_cast<uint8_t>(publicRaw[0]) == 0x04;
}

bool DeviceIdentity::rotateDeviceToken() {
    if (!storage_) return false;
    deviceToken_ = randomHex(32); ++credentialVersion_;
    return storage_->putIdentity("deviceToken", deviceToken_) && storage_->putIdentity("credentialVersion", String(credentialVersion_));
}

bool DeviceIdentity::markRegistered() { provisioningState_ = "registered"; return storage_ && storage_->putIdentity("provisioning", provisioningState_); }

bool DeviceIdentity::signPayload(const String &payload, String &signatureBase64) const {
    if (privateKeyPem_.isEmpty()) return false;
    SHA256Builder sha; sha.begin(); sha.add(reinterpret_cast<const uint8_t *>(payload.c_str()), payload.length()); sha.calculate();
    uint8_t hash[32] = {}; sha.getBytes(hash);
    String privateBinary = base64::decode(privateKeyPem_); if (privateBinary.length() < 32 || psa_crypto_init() != PSA_SUCCESS) return false;
    psa_key_attributes_t attributes = PSA_KEY_ATTRIBUTES_INIT;
    psa_set_key_type(&attributes, PSA_KEY_TYPE_ECC_KEY_PAIR(PSA_ECC_FAMILY_SECP_R1)); psa_set_key_bits(&attributes, 256);
    psa_set_key_usage_flags(&attributes, PSA_KEY_USAGE_SIGN_HASH); psa_set_key_algorithm(&attributes, PSA_ALG_ECDSA(PSA_ALG_SHA_256));
    mbedtls_svc_key_id_t key = 0; bool ok = psa_import_key(&attributes, reinterpret_cast<const uint8_t *>(privateBinary.c_str()), privateBinary.length(), &key) == PSA_SUCCESS;
    uint8_t sig[80] = {}; size_t sigLen = 0;
    ok = ok && psa_sign_hash(key, PSA_ALG_ECDSA(PSA_ALG_SHA_256), hash, sizeof(hash), sig, sizeof(sig), &sigLen) == PSA_SUCCESS;
    if (key) psa_destroy_key(key);
    psa_reset_key_attributes(&attributes);
    if (ok) signatureBase64 = base64::encode(sig, sigLen);
    return ok;
}

bool DeviceIdentity::resetWifiIdentity() {
    if (!storage_ || !rotateDeviceToken()) return false;
    storage_->clearAuth();
    storage_->clearNetwork();
    storage_->putOperation("tokenRotationPending", "1");
    provisioningState_ = "registered";
    return storage_->putIdentity("provisioning", provisioningState_);
}
