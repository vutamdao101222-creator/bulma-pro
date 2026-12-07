"""Windows BLE scanner manager built on Bleak."""

from __future__ import annotations

import asyncio
from datetime import datetime, timezone
from typing import Any

from app.services.ble_identification import identify_ble_device


def _iso_now() -> str:
    return datetime.now(timezone.utc).isoformat()


def _hex_map(values: dict[Any, bytes] | None) -> dict[str, str]:
    return {str(key): value.hex() for key, value in (values or {}).items()}


class BleScannerManager:
    """One non-overlapping, cancellable BLE scan session."""

    DEFAULT_DURATION = 15.0

    def __init__(self) -> None:
        self._lock = asyncio.Lock()
        self._scanner: Any = None
        self._task: asyncio.Task | None = None
        self._devices: dict[str, dict[str, Any]] = {}
        self._status = "idle"
        self._last_error: str | None = None
        self._started_at: str | None = None
        self._duration = self.DEFAULT_DURATION

    @property
    def scanning(self) -> bool:
        return self._task is not None and not self._task.done()

    async def adapter_status(self) -> dict[str, Any]:
        result: dict[str, Any] = {
            "adapter_present": None,
            "bluetooth_enabled": None,
            "ble_supported": True,
            "backend": "bleak",
            "error": None,
        }
        try:
            from winrt.windows.devices.radios import Radio, RadioKind, RadioState

            async def probe():
                return await Radio.get_radios_async()

            radios = await probe()
            bluetooth_radios = [
                radio for radio in radios if radio.kind == RadioKind.BLUETOOTH
            ]
            result["adapter_present"] = bool(bluetooth_radios)
            result["bluetooth_enabled"] = any(
                radio.state == RadioState.ON for radio in bluetooth_radios
            ) if bluetooth_radios else False
        except Exception as exc:
            result["error"] = str(exc)
        return result

    async def start(self, duration: float = DEFAULT_DURATION) -> dict[str, Any]:
        duration = max(3.0, min(float(duration), 60.0))
        async with self._lock:
            if self.scanning:
                return await self.snapshot()
            try:
                from bleak import BleakScanner
                self._scanner = BleakScanner(detection_callback=self._on_detection)
            except Exception as exc:
                self._status = "error"
                self._last_error = str(exc)
                return await self.snapshot()
            self._devices.clear()
            self._duration = duration
            self._status = "starting"
            self._last_error = None
            self._started_at = _iso_now()
            self._task = asyncio.create_task(self._run())
            return await self.snapshot()

    async def _run(self) -> None:
        try:
            await self._scanner.start()
            self._status = "scanning"
            await asyncio.sleep(self._duration)
        except asyncio.CancelledError:
            self._status = "stopped"
            raise
        except Exception as exc:
            self._status = "error"
            self._last_error = str(exc)
        finally:
            if self._scanner is not None:
                try:
                    await self._scanner.stop()
                except Exception as exc:
                    self._last_error = str(exc)
            if self._status == "scanning":
                self._status = "completed"
            self._scanner = None
            self._task = None

    async def stop(self) -> dict[str, Any]:
        task = self._task
        if task and not task.done():
            task.cancel()
            try:
                await task
            except asyncio.CancelledError:
                pass
        return await self.snapshot()

    def _on_detection(self, device: Any, advertisement: Any) -> None:
        address = getattr(device, "address", None)
        if not address:
            return
        name = (
            getattr(advertisement, "local_name", None)
            or getattr(device, "name", None)
            or "Unknown BLE device"
        )
        service_uuids = list(getattr(advertisement, "service_uuids", []) or [])
        manufacturer_data = _hex_map(getattr(advertisement, "manufacturer_data", None))
        identification = identify_ble_device(
            name=name,
            manufacturer_data=manufacturer_data,
            service_uuids=service_uuids,
        )
        self._devices[address] = {
            "id": address,
            "name": name,
            "address": address,
            "rssi": getattr(advertisement, "rssi", None),
            "manufacturer_data": manufacturer_data,
            "service_data": _hex_map(getattr(advertisement, "service_data", None)),
            "service_uuids": service_uuids,
            "last_seen": _iso_now(),
            "identification": identification,
            "gatt": None,
        }

    async def snapshot(self) -> dict[str, Any]:
        status = await self.adapter_status()
        return {
            "status": self._status,
            "scanning": self.scanning,
            "duration": self._duration,
            "started_at": self._started_at,
            "last_error": self._last_error,
            "adapter": status,
            "devices": sorted(
                self._devices.values(),
                key=lambda item: item.get("last_seen", ""),
                reverse=True,
            ),
        }

    async def scan_once(self, duration: float = DEFAULT_DURATION) -> dict[str, Any]:
        await self.start(duration)
        task = self._task
        if task:
            await task
        return await self.snapshot()


_manager: BleScannerManager | None = None


def get_ble_scanner() -> BleScannerManager:
    global _manager
    if _manager is None:
        _manager = BleScannerManager()
    return _manager
