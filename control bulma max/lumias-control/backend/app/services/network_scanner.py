"""Local-network discovery for the Lumias Control device picker.

The scanner only inspects the subnet(s) attached to this computer. It does not
contact Xiaomi services and it never returns device tokens.
"""

from __future__ import annotations

import asyncio
import ipaddress
import re
import socket
import subprocess
import sys
import time
from dataclasses import asdict, dataclass
from datetime import datetime, timezone
from typing import Any

import psutil

from app.lan.miot_client import MiotLanClient
from app.lan.miot_packet import HELLO_PACKET, MIOT_PORT, DiscoveredDevice, parse_hello
from app.services.discovery_protocols import (
    DiscoveryObservation,
    discover_mdns,
    discover_ssdp,
    observations_as_dict,
)


@dataclass(frozen=True)
class LocalInterface:
    name: str
    ip: str
    netmask: str
    network: str


@dataclass(frozen=True)
class LanDevice:
    ip: str
    mac: str | None
    hostname: str | None
    reachable: bool
    protocol: str
    device_id: str | None
    token_available: bool
    model: str | None
    compatible: str
    discovery_sources: list[str]


def get_local_interfaces() -> list[LocalInterface]:
    """Return active, routable IPv4 interfaces and their subnets."""

    result: list[LocalInterface] = []
    for name, addresses in psutil.net_if_addrs().items():
        stats = psutil.net_if_stats().get(name)
        if stats and not stats.isup:
            continue
        for address in addresses:
            if address.family != socket.AF_INET or not address.netmask:
                continue
            if address.address.startswith(("127.", "169.254.")):
                continue
            network = ipaddress.ip_network(
                f"{address.address}/{address.netmask}", strict=False
            )
            result.append(LocalInterface(
                name=name,
                ip=address.address,
                netmask=address.netmask,
                network=str(network),
            ))
    return result


def _arp_table() -> dict[str, str]:
    """Read the Windows ARP cache without requiring administrator rights."""

    try:
        completed = subprocess.run(
            ["arp", "-a"],
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace",
            timeout=5,
            check=False,
        )
    except (OSError, subprocess.SubprocessError):
        return {}
    entries: dict[str, str] = {}
    pattern = re.compile(
        r"^\s*(\d{1,3}(?:\.\d{1,3}){3})\s+"
        r"([0-9a-fA-F-]{11,17})\s+(?:dynamic|static)\s*$"
    )
    for line in completed.stdout.splitlines():
        match = pattern.match(line)
        if match:
            entries[match.group(1)] = match.group(2).lower()
    return entries


async def _ping(ip: str, timeout_ms: int = 250) -> bool:
    if sys.platform == "win32":
        command = ["ping.exe", "-n", "1", "-w", str(timeout_ms), ip]
    else:
        command = ["ping", "-c", "1", "-W", str(max(1, timeout_ms // 1000)), ip]
    try:
        completed = await asyncio.to_thread(
            subprocess.run,
            command,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
            timeout=max(1.0, timeout_ms / 1000 + 0.5),
            check=False,
        )
        return completed.returncode == 0
    except (OSError, subprocess.SubprocessError):
        return False


async def _ping_sweep(ips: list[str], concurrency: int = 48) -> set[str]:
    semaphore = asyncio.Semaphore(concurrency)

    async def check(ip: str) -> str | None:
        async with semaphore:
            return ip if await _ping(ip) else None

    results = await asyncio.gather(*(check(ip) for ip in ips))
    return {ip for ip in results if ip}


def _miot_hello_sync(ips: list[str], timeout: float) -> dict[str, DiscoveredDevice]:
    found: dict[str, DiscoveredDevice] = {}
    if not ips:
        return found
    with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as sock:
        sock.settimeout(0.1)
        for ip in ips:
            try:
                sock.sendto(HELLO_PACKET, (ip, MIOT_PORT))
            except OSError:
                continue
        deadline = time.monotonic() + timeout
        while time.monotonic() < deadline:
            try:
                packet, address = sock.recvfrom(1024)
            except (TimeoutError, ConnectionResetError, OSError):
                continue
            discovered = parse_hello(packet, address[0])
            if discovered:
                found[discovered.ip] = discovered
    return found


async def _hostname(ip: str) -> str | None:
    try:
        host, _, _ = await asyncio.to_thread(socket.gethostbyaddr, ip)
        return host
    except (OSError, socket.herror):
        return None


async def scan_local_network(*, max_hosts: int = 512) -> dict[str, Any]:
    """Scan the active local subnet and return only observed devices."""

    started = time.perf_counter()
    interfaces = get_local_interfaces()
    networks: list[ipaddress.IPv4Network] = []
    skipped_networks: list[str] = []
    scan_ips: set[str] = set()
    for item in interfaces:
        network = ipaddress.ip_network(item.network)
        if network.num_addresses - 2 > max_hosts:
            skipped_networks.append(str(network))
            continue
        networks.append(network)
        scan_ips.update(str(ip) for ip in network.hosts())

    if not networks:
        raise ValueError(
            "no active local subnet of /24 or smaller was found; "
            "connect to the target LAN and try again"
        )

    reachable = await _ping_sweep(sorted(scan_ips)) if scan_ips else set()
    arp = _arp_table()
    observed = sorted(reachable | (set(arp) & scan_ips), key=ipaddress.ip_address)
    direct_miot = await asyncio.to_thread(_miot_hello_sync, observed, 0.8)
    broadcast_miot = {
        item.ip: item
        for item in await MiotLanClient.discover(timeout=0.8)
    }
    miot = {**broadcast_miot, **direct_miot}
    mdns = await asyncio.to_thread(discover_mdns, 1.2)
    ssdp = await asyncio.to_thread(discover_ssdp, 1.2)
    protocol_ips: dict[str, set[str]] = {"icmp/arp": set(observed)}
    if miot:
        protocol_ips["miot-lan"] = set(miot)
    for observation in mdns + ssdp:
        if observation.ip:
            protocol_ips.setdefault(observation.protocol, set()).add(observation.ip)
    all_ips = sorted(set().union(*protocol_ips.values()), key=ipaddress.ip_address)

    async def make_device(ip: str) -> LanDevice:
        hello = miot.get(ip)
        hostname = await _hostname(ip)
        sources = [name for name, ips in protocol_ips.items() if ip in ips]
        return LanDevice(
            ip=ip,
            mac=arp.get(ip),
            hostname=hostname,
            reachable=ip in reachable or ip in arp,
            protocol="miot-lan" if hello else "unknown",
            device_id=hello.device_id if hello else None,
            token_available=hello.token_available if hello else False,
            model=None,
            compatible="candidate" if hello else "unknown",
            discovery_sources=sources,
        )

    devices = await asyncio.gather(*(make_device(ip) for ip in all_ips))
    layer_status = {
        "subnet": {
            "status": "ok" if interfaces else "unavailable",
            "interfaces": [asdict(item) for item in interfaces],
            "skipped_networks": skipped_networks,
        },
        "icmp_arp": {
            "status": "responded" if observed else "no_response",
            "host_count": len(observed),
        },
        "miot_udp": {
            "status": "responded" if miot else "no_response",
            "response_count": len(miot),
        },
        "mdns": {
            "status": "responded" if mdns else "no_response",
            "response_count": len(mdns),
            "records": observations_as_dict(mdns),
        },
        "ssdp": {
            "status": "responded" if ssdp else "no_response",
            "response_count": len(ssdp),
            "records": observations_as_dict(ssdp),
        },
    }
    return {
        "interfaces": [asdict(item) for item in interfaces],
        "devices": [asdict(item) for item in devices],
        "layers": layer_status,
        "scanned_at": datetime.now(timezone.utc).isoformat(),
        "duration_ms": round((time.perf_counter() - started) * 1000),
        "skipped_networks": skipped_networks,
        "note": (
            "A candidate means the host answered the MIoT hello packet. "
            "The exact model and read/write capability require a verified device token."
        ),
    }
