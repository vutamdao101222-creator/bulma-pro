#include "command_manager.h"

bool CommandManager::validate(const FirebaseCommand &c, int64_t nowMs) {
    if (c.commandId.isEmpty() || c.commandId.length() > 128) return false;
    if (c.status != FirebaseCommandStatus::PENDING) return false;
    if (c.expiresAt <= nowMs || c.createdAt > nowMs + 120000) return false;
    if (c.type != "power" && c.type != "mode" && c.type != "fanLevel" && c.type != "led" && c.type != "childLock") return false;
    if ((c.type == "power" || c.type == "led" || c.type == "childLock") && c.value != "true" && c.value != "false") return false;
    if (c.type == "mode" && (c.value != "0" && c.value != "1" && c.value != "2")) return false;
    if (c.type == "fanLevel" && (c.value != "1" && c.value != "2" && c.value != "3")) return false;
    return true;
}

bool CommandManager::seen(const String &commandId) const {
    for (size_t i = 0; i < seenCount_; ++i) if (seenIds_[i] == commandId) return true;
    return false;
}

bool CommandManager::accept(const FirebaseCommand &command, uint32_t nowMs) {
    if (!validate(command, static_cast<int64_t>(nowMs)) || seen(command.commandId) || count_ >= MAX_QUEUE) return false;
    queue_[count_++] = command;
    if (seenCount_ < MAX_QUEUE) seenIds_[seenCount_++] = command.commandId;
    else { for (size_t i = 1; i < MAX_QUEUE; ++i) seenIds_[i - 1] = seenIds_[i]; seenIds_[MAX_QUEUE - 1] = command.commandId; }
    return true;
}

bool CommandManager::pop(FirebaseCommand &command) {
    if (!count_) return false;
    command = queue_[0]; for (size_t i = 1; i < count_; ++i) queue_[i - 1] = queue_[i]; --count_; return true;
}

const char *CommandManager::statusName(FirebaseCommandStatus status) {
    switch (status) { case FirebaseCommandStatus::PENDING: return "pending"; case FirebaseCommandStatus::RECEIVED: return "received"; case FirebaseCommandStatus::APPLIED: return "applied"; case FirebaseCommandStatus::FAILED: return "failed"; case FirebaseCommandStatus::EXPIRED: return "expired"; default: return "unknown"; }
}
