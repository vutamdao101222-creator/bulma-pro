#include "device_storage.h"
#include <Preferences.h>

namespace {
Preferences identityPrefs;
Preferences authPrefs;
Preferences networkPrefs;
Preferences operationPrefs;
}

bool DeviceStorage::begin() {
    ready_ = identityPrefs.begin("lumias_id", false) &&
             authPrefs.begin("lumias_auth", false) &&
             networkPrefs.begin("lumias_net", false) &&
             operationPrefs.begin("lumias_ops", false);
    return ready_;
}

bool DeviceStorage::identityComplete() const {
    return ready_ && identityPrefs.getBool("complete", false);
}

bool DeviceStorage::markIdentityComplete(bool complete) {
    return ready_ && identityPrefs.putBool("complete", complete) == sizeof(bool);
}

String DeviceStorage::identity(const char *key, const String &fallback) const {
    return ready_ ? identityPrefs.getString(key, fallback) : fallback;
}

bool DeviceStorage::putIdentity(const char *key, const String &value) {
    return ready_ && identityPrefs.putString(key, value) == value.length();
}

String DeviceStorage::auth(const char *key, const String &fallback) const {
    return ready_ ? authPrefs.getString(key, fallback) : fallback;
}

bool DeviceStorage::putAuth(const char *key, const String &value) {
    return ready_ && authPrefs.putString(key, value) == value.length();
}

bool DeviceStorage::clearAuth() {
    return ready_ && authPrefs.clear();
}

String DeviceStorage::network(const char *key, const String &fallback) const {
    return ready_ ? networkPrefs.getString(key, fallback) : fallback;
}

bool DeviceStorage::putNetwork(const char *key, const String &value) {
    return ready_ && networkPrefs.putString(key, value) == value.length();
}

bool DeviceStorage::clearNetwork() {
    return ready_ && networkPrefs.clear();
}

String DeviceStorage::operation(const char *key, const String &fallback) const {
    return ready_ ? operationPrefs.getString(key, fallback) : fallback;
}

bool DeviceStorage::putOperation(const char *key, const String &value) {
    return ready_ && operationPrefs.putString(key, value) == value.length();
}

bool DeviceStorage::clearOperation(const char *key) {
    return ready_ && operationPrefs.remove(key);
}
