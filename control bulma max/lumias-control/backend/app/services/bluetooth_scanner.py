"""Backward-compatible one-shot BLE scan wrapper."""

from app.services.ble_scanner import get_ble_scanner


async def scan_bluetooth(timeout: float = 15.0):
    result = await get_ble_scanner().scan_once(timeout)
    return {
        "status": "responded" if result["devices"] else result["status"],
        "devices": result["devices"],
        "scanned_at": result["started_at"],
        "note": "BLE advertisement discovery does not prove GATT control support.",
        "error": result["last_error"],
    }
