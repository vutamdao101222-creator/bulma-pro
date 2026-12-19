#pragma once

#include <Arduino.h>

class DeviceStorage {
public:
    bool begin();
    bool identityComplete() const;
    bool markIdentityComplete(bool complete);
    String identity(const char *key, const String &fallback = "") const;
    bool putIdentity(const char *key, const String &value);

    String auth(const char *key, const String &fallback = "") const;
    bool putAuth(const char *key, const String &value);
    bool clearAuth();

    String network(const char *key, const String &fallback = "") const;
    bool putNetwork(const char *key, const String &value);
    bool clearNetwork();

    String operation(const char *key, const String &fallback = "") const;
    bool putOperation(const char *key, const String &value);
    bool clearOperation(const char *key);

private:
    bool ready_ = false;
};
