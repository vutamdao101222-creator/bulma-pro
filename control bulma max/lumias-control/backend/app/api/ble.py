"""Asynchronous BLE discovery API."""

from fastapi import APIRouter, Query

from app.services.ble_scanner import get_ble_scanner


router = APIRouter(prefix="/api/ble", tags=["ble"])


@router.get("/status")
async def status():
    data = await get_ble_scanner().snapshot()
    return {"success": True, "connection": "BLUETOOTH", "data": data, "error": None}


@router.post("/scan/start")
async def start(duration: float = Query(default=15.0, ge=3.0, le=60.0)):
    data = await get_ble_scanner().start(duration)
    return {"success": data["status"] != "error", "connection": "BLUETOOTH", "data": data, "error": data["last_error"]}


@router.post("/scan/stop")
async def stop():
    data = await get_ble_scanner().stop()
    return {"success": True, "connection": "BLUETOOTH", "data": data, "error": data["last_error"]}


@router.get("/devices")
async def devices():
    data = await get_ble_scanner().snapshot()
    return {"success": True, "connection": "BLUETOOTH", "data": data["devices"], "error": None}


@router.get("/devices/{device_id}")
async def device(device_id: str):
    data = await get_ble_scanner().snapshot()
    match = next((item for item in data["devices"] if item["id"] == device_id), None)
    return {"success": match is not None, "connection": "BLUETOOTH", "data": match, "error": None if match else "DEVICE_NOT_FOUND"}
