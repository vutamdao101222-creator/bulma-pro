"""Generic mDNS and SSDP discovery helpers.

These protocols are optional signals. A missing response is never treated as
proof that a LAN device is absent or incompatible.
"""

from __future__ import annotations

import socket
import time
from dataclasses import dataclass, asdict
from typing import Any


@dataclass(frozen=True)
class DiscoveryObservation:
    protocol: str
    ip: str | None
    details: dict[str, Any]


def _parse_ssdp_response(data: bytes, ip: str) -> DiscoveryObservation:
    lines = data.decode("utf-8", errors="replace").splitlines()
    details: dict[str, Any] = {
        "status_line": lines[0].strip() if lines else "",
    }
    for line in lines[1:]:
        if ":" not in line:
            continue
        key, value = line.split(":", 1)
        details[key.strip().lower()] = value.strip()
    return DiscoveryObservation(protocol="ssdp", ip=ip, details=details)


def discover_ssdp(timeout: float = 1.5) -> list[DiscoveryObservation]:
    """Send a standard SSDP M-SEARCH request on the local multicast group."""

    message = (
        "M-SEARCH * HTTP/1.1\r\n"
        "HOST: 239.255.255.250:1900\r\n"
        'MAN: "ssdp:discover"\r\n'
        "MX: 1\r\n"
        "ST: ssdp:all\r\n\r\n"
    ).encode("ascii")
    found: dict[tuple[str, str], DiscoveryObservation] = {}
    with socket.socket(socket.AF_INET, socket.SOCK_DGRAM, socket.IPPROTO_UDP) as sock:
        sock.setsockopt(socket.IPPROTO_IP, socket.IP_MULTICAST_TTL, 2)
        sock.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
        sock.bind(("", 0))
        sock.settimeout(0.15)
        try:
            sock.sendto(message, ("239.255.255.250", 1900))
        except OSError:
            return []
        deadline = time.monotonic() + timeout
        while time.monotonic() < deadline:
            try:
                data, address = sock.recvfrom(8192)
            except (TimeoutError, ConnectionResetError, OSError):
                continue
            observation = _parse_ssdp_response(data, address[0])
            key = (address[0], str(observation.details.get("location", "")))
            found[key] = observation
    return list(found.values())


class _MdnsListener:
    def __init__(self) -> None:
        self.observations: dict[tuple[str, str], DiscoveryObservation] = {}

    def add_service(self, zeroconf, service_type: str, name: str) -> None:  # noqa: ANN001
        try:
            info = zeroconf.get_service_info(service_type, name, timeout=500)
        except Exception:  # malformed third-party mDNS names must not abort a scan
            return
        addresses = info.parsed_addresses() if info else []
        for ip in addresses or [None]:
            details = {
                "service_type": service_type,
                "service_name": name,
                "port": info.port if info else None,
                "properties": {
                    str(key): str(value)
                    for key, value in (info.properties.items() if info else [])
                },
            }
            self.observations[(service_type, name, ip or "")] = DiscoveryObservation(
                protocol="mdns", ip=ip, details=details
            )

    def update_service(self, zeroconf, service_type: str, name: str) -> None:  # noqa: ANN001
        self.add_service(zeroconf, service_type, name)

    def remove_service(self, zeroconf, service_type: str, name: str) -> None:  # noqa: ANN001
        return


def discover_mdns(timeout: float = 1.5) -> list[DiscoveryObservation]:
    """Browse DNS-SD service types for generic mDNS advertisements."""

    try:
        from zeroconf import ServiceBrowser, Zeroconf
    except ImportError:
        return []
    listener = _MdnsListener()
    zeroconf = Zeroconf()
    browser = ServiceBrowser(zeroconf, "_services._dns-sd._udp.local.", listener)
    try:
        time.sleep(timeout)
    finally:
        browser.cancel()
        zeroconf.close()
    return list(listener.observations.values())


def observations_as_dict(observations: list[DiscoveryObservation]) -> list[dict[str, Any]]:
    return [asdict(item) for item in observations]
