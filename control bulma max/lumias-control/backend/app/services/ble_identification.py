"""Conservative BLE identification rules for Lumias."""

from __future__ import annotations

from typing import Any


def identify_ble_device(
    *,
    name: str | None,
    manufacturer_data: dict[str, str],
    service_uuids: list[str],
) -> dict[str, Any]:
    """Return evidence without guessing an unverified model."""

    haystack = (name or "").lower()
    name_hint = any(value in haystack for value in ("lumias", "bulma", "nwt"))
    return {
        "classification": "possible_lumias" if name_hint else "unknown",
        "code": "IDENTIFICATION_UNVERIFIED",
        "model": None,
        "evidence": {
            "name_hint": name_hint,
            "manufacturer_data_present": bool(manufacturer_data),
            "service_uuid_count": len(service_uuids),
        },
    }
