"""Local async communication client for MiIO / MiOT protocol devices."""
from __future__ import annotations

import asyncio
import hashlib
import json
import logging
import socket
import struct
import time
from typing import Any

from cryptography.hazmat.backends import default_backend
from cryptography.hazmat.primitives import padding
from cryptography.hazmat.primitives.ciphers import Cipher, algorithms, modes

_LOGGER = logging.getLogger(__name__)

HELLO_PACKET = bytes.fromhex("21310020ffffffffffffffffffffffffffffffffffffffffffffffffffffffff")
MAX_PROPS_PER_REQUEST = 8


class MiOTLocalDevice:
    """Async client for local MiIO / MiOT protocol communication."""

    def __init__(self, host: str, token_hex: str, port: int = 54321, did: str | None = None) -> None:
        self.host = host
        self.port = port
        self.token_hex = token_hex.strip()
        self.token = bytes.fromhex(self.token_hex)
        self.key = hashlib.md5(self.token).digest()
        self.iv = hashlib.md5(self.key + self.token).digest()
        
        self.did_str = str(did) if did is not None else None
        self.did_bytes = struct.pack("!I", int(did)) if did is not None else None
        self._server_stamp: int = 0
        self._stamp_received_at: float = 0.0
        self._msg_id: int = 0
        self._lock: asyncio.Lock | None = None

    @property
    def lock(self) -> asyncio.Lock:
        """Lazy initialized asyncio lock for current event loop."""
        if self._lock is None:
            self._lock = asyncio.Lock()
        return self._lock

    def _encrypt(self, data: bytes) -> bytes:
        """Encrypt payload with AES-128-CBC and PKCS7 padding."""
        padder = padding.PKCS7(128).padder()
        padded = padder.update(data) + padder.finalize()
        cipher = Cipher(algorithms.AES(self.key), modes.CBC(self.iv), backend=default_backend())
        encryptor = cipher.encryptor()
        return encryptor.update(padded) + encryptor.finalize()

    def _decrypt(self, data: bytes) -> bytes:
        """Decrypt AES-128-CBC payload and unpad PKCS7."""
        cipher = Cipher(algorithms.AES(self.key), modes.CBC(self.iv), backend=default_backend())
        decryptor = cipher.decryptor()
        dec_padded = decryptor.update(data) + decryptor.finalize()
        unpadder = padding.PKCS7(128).unpadder()
        return unpadder.update(dec_padded) + unpadder.finalize()

    def _sync_send_packet(self, packet: bytes, timeout: float = 2.0) -> bytes:
        """Send UDP packet synchronously with socket."""
        sock = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        sock.settimeout(timeout)
        try:
            sock.sendto(packet, (self.host, self.port))
            data, _ = sock.recvfrom(4096)
            return data
        finally:
            sock.close()

    async def _send_raw_packet(self, packet: bytes, timeout: float = 2.0) -> bytes:
        """Send raw UDP packet on executor thread and wait for response."""
        loop = asyncio.get_running_loop()
        return await loop.run_in_executor(None, self._sync_send_packet, packet, timeout)

    async def async_handshake(self) -> bool:
        """Perform UDP handshake to synchronize stamp and did."""
        try:
            resp = await self._send_raw_packet(HELLO_PACKET, timeout=2.0)
            if len(resp) < 32 or resp[:2] != b"\x21\x31":
                _LOGGER.warning("Invalid handshake response from %s: %s", self.host, resp.hex())
                return False
            
            magic, length, unknown, did_bytes, stamp = struct.unpack("!2sH4s4sI", resp[:16])
            self.did_bytes = did_bytes
            did_int = int.from_bytes(did_bytes, "big")
            self.did_str = str(did_int)
            self._server_stamp = stamp
            self._stamp_received_at = time.monotonic()
            return True
        except Exception as err:
            _LOGGER.debug("Handshake failed with %s: %s", self.host, err)
            return False

    def _get_current_stamp(self) -> int:
        """Calculate current stamp based on elapsed time since handshake."""
        elapsed = int(time.monotonic() - self._stamp_received_at)
        return (self._server_stamp + elapsed + 1) & 0xFFFFFFFF

    async def async_send_command(
        self,
        method: str,
        params: Any,
        retries: int = 2,
        timeout: float = 2.5,
    ) -> dict[str, Any]:
        """Send encrypted MiIO / MiOT JSON-RPC command."""
        async with self.lock:
            for attempt in range(retries + 1):
                try:
                    # If we don't have did or stamp, or if stamp is older than 60s, do a handshake
                    if self.did_bytes is None or (time.monotonic() - self._stamp_received_at > 60):
                        if not await self.async_handshake():
                            raise ConnectionError(f"Could not perform handshake with {self.host}")

                    self._msg_id = (self._msg_id % 9999) + 1
                    req_dict = {
                        "id": self._msg_id,
                        "method": method,
                        "params": params,
                    }
                    raw_json = json.dumps(req_dict, separators=(",", ":")).encode("utf-8")
                    enc_payload = self._encrypt(raw_json)
                    packet_len = 32 + len(enc_payload)
                    current_stamp = self._get_current_stamp()

                    pkt_header = struct.pack(
                        "!2sH4s4sI",
                        b"\x21\x31",
                        packet_len,
                        b"\x00\x00\x00\x00",
                        self.did_bytes,
                        current_stamp,
                    )
                    checksum = hashlib.md5(pkt_header + self.token + enc_payload).digest()
                    full_packet = pkt_header + checksum + enc_payload

                    resp_bytes = await self._send_raw_packet(full_packet, timeout=timeout)
                    if len(resp_bytes) < 32:
                        raise ValueError(f"Packet too short ({len(resp_bytes)} bytes)")

                    # Parse header and update stamp
                    _, _, _, _, resp_stamp = struct.unpack("!2sH4s4sI", resp_bytes[:16])
                    self._server_stamp = resp_stamp
                    self._stamp_received_at = time.monotonic()

                    dec_payload = self._decrypt(resp_bytes[32:])
                    data = json.loads(dec_payload.decode("utf-8"))
                    return data
                except Exception as err:
                    _LOGGER.debug(
                        "Command '%s' to %s attempt %d/%d failed: %s",
                        method,
                        self.host,
                        attempt + 1,
                        retries + 1,
                        err,
                    )
                    # Invalidate stamp on error so next attempt handshakes fresh
                    self.did_bytes = None
                    if attempt == retries:
                        raise ConnectionError(f"Failed to communicate with {self.host}: {err}") from err
                    await asyncio.sleep(0.1)

        raise ConnectionError(f"Failed to send command to {self.host}")

    async def async_get_properties(
        self,
        prop_requests: list[dict[str, Any]],
        chunk_size: int = MAX_PROPS_PER_REQUEST,
    ) -> dict[tuple[int, int], Any]:
        """Fetch MIoT properties in chunks to prevent packet buffer overflow. Returns mapping of (siid, piid) -> value."""
        if not self.did_str:
            if not await self.async_handshake():
                raise ConnectionError(f"Handshake failed with {self.host}")

        output: dict[tuple[int, int], Any] = {}

        # Chunk the requests
        for i in range(0, len(prop_requests), chunk_size):
            chunk = prop_requests[i : i + chunk_size]
            params = []
            for prop in chunk:
                p = dict(prop)
                p["did"] = self.did_str
                params.append(p)

            resp = await self.async_send_command("get_properties", params)
            results = resp.get("result", [])
            for item in results:
                siid = item.get("siid")
                piid = item.get("piid")
                code = item.get("code", 0)
                val = item.get("value")
                if siid is not None and piid is not None and code == 0:
                    output[(siid, piid)] = val
                elif code != 0:
                    _LOGGER.debug("Property (siid: %s, piid: %s) returned error code: %s", siid, piid, code)

        return output

    async def async_set_property(self, siid: int, piid: int, value: Any) -> bool:
        """Set a MIoT property value."""
        if not self.did_str:
            if not await self.async_handshake():
                raise ConnectionError(f"Handshake failed with {self.host}")

        params = [{
            "did": self.did_str,
            "siid": siid,
            "piid": piid,
            "value": value,
        }]

        resp = await self.async_send_command("set_properties", params)
        results = resp.get("result", [])
        if results and results[0].get("code") == 0:
            return True
        
        _LOGGER.warning(
            "Failed to set property (siid: %s, piid: %s, val: %s): %s",
            siid,
            piid,
            value,
            resp,
        )
        return False

    async def async_call_action(self, siid: int, aiid: int, in_params: list[Any] | None = None) -> bool:
        """Call a MIoT action."""
        if not self.did_str:
            if not await self.async_handshake():
                raise ConnectionError(f"Handshake failed with {self.host}")

        params = {
            "did": self.did_str,
            "siid": siid,
            "aiid": aiid,
            "in": in_params or [],
        }

        resp = await self.async_send_command("action", params)
        code = resp.get("result", {}).get("code", resp.get("code"))
        return code == 0


def _sync_discover_devices(timeout: float = 1.0) -> list[dict[str, Any]]:
    """Synchronously discover Xiaomi devices by broadcasting UDP hello."""
    sock = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    sock.setsockopt(socket.SOL_SOCKET, socket.SO_BROADCAST, 1)
    sock.settimeout(0.3)

    broadcast_targets = [
        ("255.255.255.255", 54321),
        ("192.168.1.255", 54321),
        ("192.168.0.255", 54321),
    ]
    for target in broadcast_targets:
        try:
            sock.sendto(HELLO_PACKET, target)
        except Exception:
            pass

    discovered: dict[str, dict[str, Any]] = {}
    end_time = time.monotonic() + timeout

    while time.monotonic() < end_time:
        try:
            data, addr = sock.recvfrom(1024)
            if len(data) >= 32 and data[:2] == b"\x21\x31":
                magic, length, unknown, did_bytes, stamp = struct.unpack("!2sH4s4sI", data[:16])
                did_int = int.from_bytes(did_bytes, "big")
                ip = addr[0]
                if did_int > 0 and ip not in discovered:
                    discovered[ip] = {
                        "ip": ip,
                        "did": str(did_int),
                        "did_hex": did_bytes.hex(),
                        "stamp": stamp,
                    }
        except (socket.timeout, TimeoutError):
            pass
        except Exception as ex:
            _LOGGER.debug("Discovery socket read error: %s", ex)

    sock.close()
    return list(discovered.values())


async def async_discover_devices(timeout: float = 1.0) -> list[dict[str, Any]]:
    """Discover Xiaomi devices on LAN by broadcasting MiIO hello packet asynchronously."""
    loop = asyncio.get_running_loop()
    return await loop.run_in_executor(None, _sync_discover_devices, timeout)
