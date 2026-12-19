#pragma once

#include <Arduino.h>

enum class FirebaseCommandStatus : uint8_t { PENDING, RECEIVED, APPLIED, FAILED, EXPIRED, UNKNOWN };

struct FirebaseCommand {
    String commandId;
    String type;
    String value;
    String requestedBy;
    int64_t createdAt = 0;
    int64_t expiresAt = 0;
    FirebaseCommandStatus status = FirebaseCommandStatus::UNKNOWN;
};

class CommandManager {
public:
    bool accept(const FirebaseCommand &command, uint32_t nowMs);
    bool pop(FirebaseCommand &command);
    bool seen(const String &commandId) const;
    size_t queued() const { return count_; }
    static bool validate(const FirebaseCommand &command, int64_t nowMs);
    static const char *statusName(FirebaseCommandStatus status);

private:
    static constexpr size_t MAX_QUEUE = 4;
    FirebaseCommand queue_[MAX_QUEUE];
    String seenIds_[MAX_QUEUE];
    size_t count_ = 0;
    size_t seenCount_ = 0;
};
