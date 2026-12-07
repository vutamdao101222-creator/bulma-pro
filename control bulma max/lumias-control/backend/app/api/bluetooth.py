"""BLE discovery endpoint."""

from fastapi import APIRouter, Query

from app.services.bluetooth_scanner import scan_bluetooth


router = APIRouter(prefix="/api/bluetooth", tags=["bluetooth"])


@router.post("/scan")
async def scan(timeout: float = Query(default=8.0, ge=3.0, le=30.0)):
    result = await scan_bluetooth(timeout)
    return {
        "success": result["status"] not in {"error", "unavailable"},
        "connection": "BLUETOOTH",
        "data": result,
        "error": result.get("error"),
    }
