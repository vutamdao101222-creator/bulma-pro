"""Independent Lumias Bulma Max adapter.

The adapter owns device protocol details. API and UI layers should only see
normalized state and explicit communication errors.
"""

from __future__ import annotations

import asyncio
from dataclasses import dataclass
from typing import Any

from app.errors import (
    AuthenticationRequiredError,
    CommandFailedError,
    DeviceOfflineError,
    PropertyNotSupportedError,
)
from app.lan.miot_client import MiotLanClient
from app.lan.miot_packet import DiscoveredDevice


MODEL = "nwt.airp.lusair"

PROPERTY_MAP: dict[str, tuple[int, int]] = {
    "power": (2, 1),
    "fault": (2, 2),
    "mode": (2, 3),
    "fan_level": (2, 4),
    "air_quality": (3, 1),
    "pm1": (3, 2),
    "indicator_light": (4, 1),
    "physical_controls_locked": (5, 1),
    "voc": (6, 1),
    "filter_life": (6, 2),
}


@dataclass(frozen=True)
class LumiasCredentials:
    ip: str
    device_id: str
    token: str
    device_stamp: int | None = None


class LumiasBulmaMaxAdapter:
    """Direct LAN adapter; never falls back to cloud."""

    def __init__(self, credentials: LumiasCredentials, timeout: float = 3.0):
        if not credentials.token:
            raise AuthenticationRequiredError("a local device token is required")
        self.credentials = credentials
        self.client = MiotLanClient(
            ip=credentials.ip,
            device_id=credentials.device_id,
            token=credentials.token,
            timeout=timeout,
            device_stamp=credentials.device_stamp,
        )
        self._lock = asyncio.Lock()

    @staticmethod
    async def discover(
        timeout: float = 2.0, target_ip: str | None = None
    ) -> list[DiscoveredDevice]:
        return await MiotLanClient.discover(timeout, target_ip)

    async def connect(self) -> dict[str, Any]:
        async with self._lock:
            result = await self.client.request("miIO.info", [])
        if result.get("code", 0) not in (0, None):
            raise DeviceOfflineError(f"device rejected miIO.info: {result}")
        info = result.get("result")
        if not isinstance(info, dict):
            raise DeviceOfflineError("device returned no miIO.info object")
        model = info.get("model")
        if model and model != MODEL:
            raise DeviceOfflineError(f"unexpected model: {model}")
        return {"model": model, "firmware": info.get("fw_ver")}

    async def read_properties(self, names: list[str] | None = None) -> dict[str, Any]:
        requested = names or list(PROPERTY_MAP)
        params = [
            {
                "did": self.credentials.device_id,
                "siid": PROPERTY_MAP[name][0],
                "piid": PROPERTY_MAP[name][1],
            }
            for name in requested
            if name in PROPERTY_MAP
        ]
        if len(params) != len(requested):
            unknown = sorted(set(requested) - set(PROPERTY_MAP))
            raise PropertyNotSupportedError(f"unknown properties: {unknown}")
        async with self._lock:
            response = await self.client.request("get_properties", params)
        result = response.get("result")
        if not isinstance(result, list):
            raise DeviceOfflineError("device returned an invalid property response")
        state: dict[str, Any] = {}
        failures: list[str] = []
        for name, item in zip(requested, result):
            if item.get("code", 0) != 0 or "value" not in item:
                failures.append(name)
                continue
            state[name] = item["value"]
        if failures and not state:
            raise PropertyNotSupportedError(f"properties unavailable: {failures}")
        if failures:
            state["_unsupported"] = failures
        return state

    async def write_property(self, name: str, value: Any, verify: bool = True) -> dict[str, Any]:
        if name not in PROPERTY_MAP:
            raise PropertyNotSupportedError(name)
        siid, piid = PROPERTY_MAP[name]
        async with self._lock:
            response = await self.client.request(
                "set_properties",
                [{"did": self.credentials.device_id, "siid": siid, "piid": piid, "value": value}],
            )
            result = response.get("result")
            if not isinstance(result, list) or any(item.get("code", 0) != 0 for item in result):
                raise CommandFailedError(f"device rejected property write: {response}")
            if not verify:
                return {"requested": value, "verified": False}
            verification = await self.client.request(
                "get_properties", [{"did": self.credentials.device_id, "siid": siid, "piid": piid}]
            )
        values = verification.get("result")
        if not isinstance(values, list) or not values or values[0].get("value") != value:
            raise CommandFailedError(
                f"command response did not verify requested value for {name}"
            )
        return {"requested": value, "verified": True, "value": values[0]["value"]}
