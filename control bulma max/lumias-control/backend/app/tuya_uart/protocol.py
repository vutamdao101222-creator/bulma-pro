"""Pure Tuya MCU UART framing and Bulma Max datapoint codec.

The supplied Tuya SDK defines a 0x55AA framed protocol between the Wi-Fi
module and the purifier MCU.  This module deliberately contains no serial I/O
so the framing rules can be tested without hardware.
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Any


START = b"\x55\xaa"
VERSION_MODULE_TO_MCU = 0x00
VERSION_MCU_TO_MODULE = 0x03
CMD_HEARTBEAT = 0x00
CMD_PRODUCT_INFO = 0x01
CMD_WORK_MODE = 0x02
CMD_WIFI_STATE = 0x03
CMD_RESET_WIFI = 0x04
CMD_RESET_WIFI_MODE = 0x05
CMD_DP_CONTROL = 0x06
CMD_DP_STATUS = 0x07
CMD_QUERY_STATUS = 0x08

DP_BOOL = 0x01
DP_VALUE = 0x02
DP_STRING = 0x03
DP_ENUM = 0x04
DP_BITMAP = 0x05


@dataclass(frozen=True)
class TuyaFrame:
    version: int
    command: int
    data: bytes


@dataclass(frozen=True)
class TuyaDpRecord:
    dpid: int
    data_type: int
    raw_value: bytes
    value: Any


@dataclass(frozen=True)
class DpDefinition:
    name: str
    dpid: int
    data_type: int
    writable: bool
    values: tuple[str, ...] = ()


DP_DEFINITIONS: dict[str, DpDefinition] = {
    "power": DpDefinition("power", 1, DP_BOOL, True),
    "pm25": DpDefinition("pm25", 2, DP_VALUE, False),
    "mode": DpDefinition("mode", 3, DP_ENUM, True, ("auto", "sleep", "normal")),
    "fan_level": DpDefinition("fan_level", 4, DP_ENUM, True, ("low", "med", "high")),
    "filter_life": DpDefinition("filter_life", 5, DP_VALUE, False),
    "child_lock": DpDefinition("child_lock", 7, DP_BOOL, True),
    "light": DpDefinition("light", 8, DP_BOOL, True),
    "air_quality": DpDefinition("air_quality", 21, DP_ENUM, False, ("great", "good", "medium", "severe")),
    "fault": DpDefinition("fault", 22, DP_BITMAP, False),
    "voc": DpDefinition("voc", 101, DP_ENUM, False, ("clean", "mild", "medium", "severe")),
    "auto_off": DpDefinition("auto_off", 102, DP_BOOL, False),
}

DP_BY_ID = {definition.dpid: definition for definition in DP_DEFINITIONS.values()}


class TuyaProtocolError(ValueError):
    """Raised when a Tuya UART frame or DP record is malformed."""


def _checksum(payload: bytes) -> int:
    return sum(payload) & 0xFF


def encode_frame(version: int, command: int, data: bytes = b"") -> bytes:
    if not 0 <= version <= 0xFF or not 0 <= command <= 0xFF:
        raise TuyaProtocolError("version and command must fit in one byte")
    if len(data) > 0xFFFF:
        raise TuyaProtocolError("frame payload is too large")
    header = START + bytes((version, command)) + len(data).to_bytes(2, "big")
    return header + data + bytes((_checksum(header + data),))


def parse_frame(packet: bytes) -> TuyaFrame:
    if len(packet) < 7 or packet[:2] != START:
        raise TuyaProtocolError("invalid Tuya frame header")
    data_len = int.from_bytes(packet[4:6], "big")
    expected_len = 7 + data_len
    if len(packet) != expected_len:
        raise TuyaProtocolError("Tuya frame length does not match its header")
    if _checksum(packet[:-1]) != packet[-1]:
        raise TuyaProtocolError("Tuya frame checksum mismatch")
    return TuyaFrame(version=packet[2], command=packet[3], data=packet[6:-1])


def parse_frames_from_buffer(buffer: bytearray) -> list[TuyaFrame]:
    """Extract complete frames in-place, keeping an incomplete tail."""

    frames: list[TuyaFrame] = []
    while True:
        start = buffer.find(START)
        if start < 0:
            # Preserve a possible first start byte split across reads.
            if buffer[-1:] == START[:1]:
                del buffer[:-1]
            else:
                buffer.clear()
            return frames
        if start:
            del buffer[:start]
        if len(buffer) < 7:
            return frames
        data_len = int.from_bytes(buffer[4:6], "big")
        total = 7 + data_len
        if len(buffer) < total:
            return frames
        packet = bytes(buffer[:total])
        del buffer[:total]
        try:
            frames.append(parse_frame(packet))
        except TuyaProtocolError:
            # A bad frame should not prevent a later valid frame in the stream.
            continue


def encode_dp_record(dpid: int, data_type: int, value: Any) -> bytes:
    if not 0 <= dpid <= 0xFF or not 0 <= data_type <= 0xFF:
        raise TuyaProtocolError("dpid and type must fit in one byte")
    if data_type == DP_BOOL:
        raw = bytes((1 if bool(value) else 0,))
    elif data_type in (DP_ENUM,):
        if not isinstance(value, int) or not 0 <= value <= 0xFF:
            raise TuyaProtocolError("enum DP values must be an integer byte")
        raw = bytes((value,))
    elif data_type in (DP_VALUE, DP_BITMAP):
        if not isinstance(value, int) or not 0 <= value <= 0xFFFFFFFF:
            raise TuyaProtocolError("value/bitmap DP values must be an unsigned integer")
        raw = int(value).to_bytes(4, "big")
    elif data_type == DP_STRING:
        raw = value.encode("utf-8") if isinstance(value, str) else bytes(value)
    else:
        raw = bytes(value)
    return bytes((dpid, data_type)) + len(raw).to_bytes(2, "big") + raw


def encode_control_frame(records: list[bytes]) -> bytes:
    return encode_frame(VERSION_MODULE_TO_MCU, CMD_DP_CONTROL, b"".join(records))


def decode_dp_records(data: bytes) -> list[TuyaDpRecord]:
    records: list[TuyaDpRecord] = []
    offset = 0
    while offset < len(data):
        if len(data) - offset < 4:
            raise TuyaProtocolError("truncated DP record header")
        dpid, data_type = data[offset], data[offset + 1]
        value_len = int.from_bytes(data[offset + 2:offset + 4], "big")
        start = offset + 4
        end = start + value_len
        if end > len(data):
            raise TuyaProtocolError("truncated DP record value")
        raw = data[start:end]
        if data_type == DP_BOOL:
            if value_len != 1:
                raise TuyaProtocolError("bool DP must be one byte")
            value: Any = bool(raw[0])
        elif data_type in (DP_ENUM,):
            if value_len != 1:
                raise TuyaProtocolError("enum DP must be one byte")
            value = raw[0]
        elif data_type in (DP_VALUE, DP_BITMAP):
            if value_len != 4:
                raise TuyaProtocolError("value/bitmap DP must be four bytes")
            value = int.from_bytes(raw, "big")
        elif data_type == DP_STRING:
            value = raw.decode("utf-8", errors="replace")
        else:
            value = raw.hex()
        records.append(TuyaDpRecord(dpid, data_type, raw, value))
        offset = end
    return records


def _display_value(definition: DpDefinition, value: Any) -> Any:
    if definition.values and isinstance(value, int):
        return definition.values[value] if value < len(definition.values) else value
    return value


def normalize_state(records: list[TuyaDpRecord]) -> dict[str, Any]:
    state: dict[str, Any] = {}
    for record in records:
        definition = DP_BY_ID.get(record.dpid)
        if definition is None:
            state[f"dp_{record.dpid}"] = record.value
            continue
        state[definition.name] = _display_value(definition, record.value)
    return state
