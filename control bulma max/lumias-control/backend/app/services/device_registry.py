"""Resolve the persisted Lumias device on the current LAN."""

from __future__ import annotations

from typing import Any

from app.adapters.lumias_bulma_max import LumiasBulmaMaxAdapter, LumiasCredentials
from app.lan.miot_client import MiotLanClient
from app.services.network_scanner import _arp_table
from app.services.pairing import active_setup_ip
from app.services.secure_store import load_device, save_device


async def refresh_saved_device_location() -> dict[str, Any] | None:
    """Locate the saved device without requiring an authenticated command.

    This is intentionally lighter than ``resolve_saved_device`` and is used
    by the background monitor.  A MIoT hello contains the stable device id and
    current packet stamp, so it is enough to follow a DHCP address change even
    when the stored control token is temporarily unusable.
    """

    record = load_device()
    if not record or not record.get("device_id"):
        return record

    async def observe(ip: str | None) -> bool:
        if not ip or ip == active_setup_ip():
            return False
        devices = await MiotLanClient.discover(timeout=0.8, target_ip=ip)
        hello = next(
            (item for item in devices if item.device_id == str(record["device_id"])),
            None,
        )
        if hello is None:
            return False
        changed = record.get("ip") != hello.ip or record.get("stamp") != hello.stamp
        record["ip"] = hello.ip
        record["stamp"] = hello.stamp
        if changed:
            save_device(record)
        return True

    if await observe(record.get("ip")):
        return record

    wanted_mac = str(record.get("mac") or "").replace("-", ":").lower()
    for ip, mac in _arp_table().items():
        if wanted_mac and mac.replace("-", ":").lower() == wanted_mac:
            if await observe(ip):
                return record

    for discovered in await LumiasBulmaMaxAdapter.discover(timeout=1.5):
        if discovered.device_id == str(record["device_id"]):
            record["ip"] = discovered.ip
            record["stamp"] = discovered.stamp
            save_device(record)
            return record
    return record


async def resolve_saved_device() -> tuple[LumiasBulmaMaxAdapter | None, dict[str, Any] | None]:
    record = load_device()
    if not record or not record.get("device_id") or not record.get("token"):
        return None, record

    async def try_ip(ip: str | None) -> LumiasBulmaMaxAdapter | None:
        if not ip or ip == active_setup_ip():
            return None
        hello_devices = await MiotLanClient.discover(timeout=1.5, target_ip=ip)
        hello = next(
            (item for item in hello_devices if item.device_id == str(record["device_id"])),
            None,
        )
        if hello is None:
            return None

        # The address is only a locator. Persist it as soon as the stable
        # MIoT device id answers, even if authentication fails afterwards.
        # This lets the next attempt follow DHCP address changes.
        address_changed = record.get("ip") != ip
        record["ip"] = ip
        record["stamp"] = hello.stamp
        record["lan_reachable"] = True
        if address_changed:
            save_device(record)

        # Prefer the encrypted token already stored by provisioning, but also
        # test a non-zero token from the current hello packet. Some firmware
        # exposes a usable token here; ignoring it would make recovery
        # impossible even though the documentated discovery path succeeded.
        candidate_tokens = [str(record["token"])]
        if hello.token and hello.token.lower() != candidate_tokens[0].lower():
            candidate_tokens.append(hello.token.lower())

        for token in candidate_tokens:
            adapter = LumiasBulmaMaxAdapter(LumiasCredentials(
                ip=ip,
                device_id=str(record["device_id"]),
                token=token,
                device_stamp=hello.stamp,
            ))
            try:
                await adapter.connect()
                if token.lower() != str(record["token"]).lower():
                    record["token"] = token
                    record["token_source"] = "lan_hello"
                record["auth_state"] = "authenticated"
                save_device(record)
                return adapter
            except Exception:
                continue

        # Hello is unencrypted and proves the host is alive; failure here
        # means no tested local token was accepted.
        record["auth_state"] = "token_rejected"
        save_device(record)
        return None

    adapter = await try_ip(record.get("ip"))
    if adapter:
        return adapter, record

    # Some Windows Mobile Hotspot adapters do not forward broadcasts. Use the
    # ARP cache as a bounded fallback instead of sweeping the whole subnet
    # from a status endpoint.
    wanted_mac = str(record.get("mac") or "").replace("-", ":").lower()
    for ip, mac in _arp_table().items():
        if wanted_mac and mac.replace("-", ":").lower() == wanted_mac:
            adapter = await try_ip(ip)
            if adapter:
                return adapter, record

    # After provisioning, the AP address is stale. The device id is stable,
    # so rediscover the current LAN address without exposing the token.
    for discovered in await LumiasBulmaMaxAdapter.discover(timeout=2.5):
        if discovered.ip == active_setup_ip():
            continue
        if discovered.device_id != str(record["device_id"]):
            continue
        adapter = await try_ip(discovered.ip)
        if adapter:
            record["ip"] = discovered.ip
            save_device(record)
            return adapter, record
    return None, record
