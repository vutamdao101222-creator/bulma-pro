"""Small UDP transport for direct MIoT LAN requests."""

from __future__ import annotations

import asyncio
import ipaddress
import itertools
import socket
import struct
import time
from typing import Any

import psutil

from app.errors import ReadTimeoutError
from app.lan.miot_packet import (
    HELLO_PACKET,
    MIOT_PORT,
    DiscoveredDevice,
    decode_response,
    encode_command,
    parse_hello,
)


class MiotLanClient:
    """UDP client with no cloud fallback."""

    def __init__(
        self,
        *,
        ip: str,
        device_id: str,
        token: str,
        timeout: float = 3.0,
        device_stamp: int | None = None,
    ):
        self.ip = ip
        self.device_id = device_id
        self.token = token
        self.timeout = timeout
        self.device_stamp = device_stamp
        self._stamp_received_at = time.monotonic() if device_stamp is not None else 0.0
        self._message_ids = itertools.count(1)

    def _current_stamp(self) -> int | None:
        """Project the last device stamp forward to the current moment.

        MiIO devices use their own seconds counter in the encrypted header.
        Reusing the raw Hello stamp after a delayed request can cause an
        otherwise valid command to be silently ignored.
        """

        if self.device_stamp is None:
            return None
        elapsed = max(0, int(time.monotonic() - self._stamp_received_at))
        return (int(self.device_stamp) + elapsed + 1) & 0xFFFFFFFF

    async def request(self, method: str, params: Any) -> dict[str, Any]:
        message_id = next(self._message_ids)
        packet = encode_command(
            device_id=self.device_id,
            token=self.token,
            message_id=message_id,
            payload={"id": message_id, "method": method, "params": params},
            timestamp=self._current_stamp(),
        )
        return await asyncio.to_thread(self._request_sync, packet)

    def _request_sync(self, packet: bytes) -> dict[str, Any]:
        with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as sock:
            sock.settimeout(self.timeout)
            response = None
            for attempt in range(3):
                sock.sendto(packet, (self.ip, MIOT_PORT))
                try:
                    response, _ = sock.recvfrom(8192)
                    break
                except TimeoutError as exc:
                    if attempt == 2:
                        raise ReadTimeoutError(
                            "device did not answer after 3 attempts"
                        ) from exc
            if response is None:
                raise ReadTimeoutError("device did not answer before timeout")
        if len(response) >= 16:
            self.device_stamp = struct.unpack(">I", response[12:16])[0]
            self._stamp_received_at = time.monotonic()
        return decode_response(packet=response, token=self.token)

    @staticmethod
    async def discover(
        timeout: float = 2.0, target_ip: str | None = None
    ) -> list[DiscoveredDevice]:
        return await asyncio.to_thread(
            MiotLanClient._discover_sync, timeout, target_ip
        )

    @staticmethod
    def _discover_sync(
        timeout: float, target_ip: str | None = None
    ) -> list[DiscoveredDevice]:
        found: dict[tuple[str, str], DiscoveredDevice] = {}
        deadline = time.monotonic() + timeout
        with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as sock:
            sock.setsockopt(socket.SOL_SOCKET, socket.SO_BROADCAST, 1)
            sock.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
            sock.bind(("", 0))
            sock.settimeout(0.2)
            if target_ip:
                destinations = {target_ip}
            else:
                destinations = {"255.255.255.255"}
                for local_ip in _local_ipv4_addresses():
                    # A /24 fallback covers the common home-LAN layout and
                    # keeps discovery independent of third-party libraries.
                    destinations.add(str(ipaddress.ip_network(
                        f"{local_ip}/24", strict=False
                    ).broadcast_address))
            for destination in destinations:
                sock.sendto(HELLO_PACKET, (destination, MIOT_PORT))
            while time.monotonic() < deadline:
                try:
                    packet, address = sock.recvfrom(1024)
                except TimeoutError:
                    continue
                device = parse_hello(packet, address[0])
                if device:
                    found[(device.ip, device.device_id)] = device
        return sorted(found.values(), key=lambda item: (item.ip, item.device_id))


def _local_ipv4_addresses() -> set[str]:
    """Best-effort local IPv4 discovery for directed broadcast support."""

    addresses: set[str] = set()
    for interface_addresses in psutil.net_if_addrs().values():
        for address in interface_addresses:
            if address.family == socket.AF_INET and not address.address.startswith(("127.", "169.254.")):
                addresses.add(address.address)
    try:
        host_addresses = socket.gethostbyname_ex(socket.gethostname())[2]
        addresses.update(
            ip for ip in host_addresses
            if not ip.startswith("127.") and "." in ip
        )
    except OSError:
        pass
    return addresses
