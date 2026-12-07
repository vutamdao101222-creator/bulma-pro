"""Stable error types exposed by the device adapter."""


class LumiasError(Exception):
    """Base class for expected device communication failures."""

    code = "DEVICE_ERROR"


class LanUnavailableError(LumiasError):
    code = "LAN_UNAVAILABLE"


class DeviceNotFoundError(LumiasError):
    code = "DEVICE_NOT_FOUND"


class DeviceOfflineError(LumiasError):
    code = "DEVICE_OFFLINE"


class AuthenticationRequiredError(LumiasError):
    code = "AUTHENTICATION_REQUIRED"


class ReadTimeoutError(LumiasError):
    code = "READ_TIMEOUT"


class CommandFailedError(LumiasError):
    code = "COMMAND_FAILED"


class PropertyNotSupportedError(LumiasError):
    code = "PROPERTY_NOT_SUPPORTED"
