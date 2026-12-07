"""Minimal MIoT LAN packet codec.

The codec is deliberately standalone. It has no Xiaomi Home or Home
Assistant dependency and only implements the packet operations required by the
Lumias adapter.
"""

from __future__ import annotations

import hashlib
import json
import struct
import time
from dataclasses import dataclass
from typing import Any

from cryptography.hazmat.backends import default_backend
from cryptography.hazmat.primitives import padding
from cryptography.hazmat.primitives.ciphers import Cipher, algorithms, modes


MAGIC = 0x2131
HEADER_LENGTH = 32
MIOT_PORT = 54321
HELLO_PACKET = bytes.fromhex(
    "21310020ffffffffffffffffffffffffffffffffffffffffffffffffffffffff"
)


def _token_bytes(token: str) -> bytes:
    try:
        value = bytes.fromhex(token)
    except ValueError as exc:
        raise ValueError("device token must be hexadecimal") from exc
    if len(value) != 16:
        raise ValueError("device token must contain 16 bytes")
    return value


def _device_id_int(device_id: str) -> int:
    try:
        if device_id.lower().startswith("0x"):
            return int(device_id, 16)
        return int(device_id, 10)
    except ValueError as exc:
        raise ValueError("device id must be numeric") from exc


def _cipher(token: bytes) -> Cipher:
    key = hashlib.md5(token).digest()
    iv = hashlib.md5(key + token).digest()
    return Cipher(
        algorithms.AES(key), modes.CBC(iv), backend=default_backend()
    )


def encode_command(
    *,
    device_id: str,
    token: str,
    message_id: int,
    payload: dict[str, Any],
    timestamp: int | None = None,
) -> bytes:
    """Encode a JSON MIoT command into a device packet."""

    token_raw = _token_bytes(token)
    clear = json.dumps(payload, ensure_ascii=False, separators=(",", ":")).encode()
    padder = padding.PKCS7(algorithms.AES.block_size).padder()
    padded = padder.update(clear) + padder.finalize()
    encryptor = _cipher(token_raw).encryptor()
    encrypted = encryptor.update(padded) + encryptor.finalize()
    packet_length = HEADER_LENGTH + len(encrypted)
    packet_timestamp = int(time.time()) if timestamp is None else timestamp
    header = struct.pack(
        ">HHQI16s",
        MAGIC,
        packet_length,
        _device_id_int(device_id),
        packet_timestamp,
        token_raw,
    )
    digest = hashlib.md5(header + encrypted).digest()
    return struct.pack(
        ">HHQI16s", MAGIC, packet_length, _device_id_int(device_id), packet_timestamp, digest
    ) + encrypted


def decode_response(*, packet: bytes, token: str) -> dict[str, Any]:
    """Validate, decrypt and decode a MIoT response packet."""

    token_raw = _token_bytes(token)
    if len(packet) < HEADER_LENGTH:
        raise ValueError("packet shorter than MIoT header")
    magic, packet_length = struct.unpack(">HH", packet[:4])
    if magic != MAGIC:
        raise ValueError("invalid MIoT packet magic")
    if packet_length != len(packet):
        raise ValueError("invalid MIoT packet length")

    supplied_digest = packet[16:32]
    check_header = bytearray(packet[:32])
    check_header[16:32] = token_raw
    expected_digest = hashlib.md5(bytes(check_header) + packet[32:]).digest()
    if supplied_digest != expected_digest:
        raise ValueError("invalid MIoT packet checksum")

    decryptor = _cipher(token_raw).decryptor()
    padded = decryptor.update(packet[32:]) + decryptor.finalize()
    unpadder = padding.PKCS7(algorithms.AES.block_size).unpadder()
    clear = unpadder.update(padded) + unpadder.finalize()
    return json.loads(clear.rstrip(b"\x00"))


@dataclass(frozen=True)
class DiscoveredDevice:
    """Non-secret information returned by the UDP hello response."""

    ip: str
    device_id: str
    stamp: int
    token_available: bool
    # Kept inside the backend pairing session only. API discovery endpoints
    # deliberately project this object without exposing the token.
    token: str | None = None


def parse_hello(packet: bytes, ip: str) -> DiscoveredDevice | None:
    """Parse a 32-byte MIoT hello response without exposing its token."""

    if len(packet) < HEADER_LENGTH:
        return None
    magic, length = struct.unpack(">HH", packet[:4])
    if magic != MAGIC or length != HEADER_LENGTH:
        return None
    device_id = str(struct.unpack(">I", packet[8:12])[0])
    stamp = struct.unpack(">I", packet[12:16])[0]
    raw_token = packet[16:32]
    token_available = raw_token not in (b"\x00" * 16, b"\xff" * 16)
    return DiscoveredDevice(
        ip=ip,
        device_id=device_id,
        stamp=stamp,
        token_available=token_available,
        token=raw_token.hex() if token_available else None,
    )
