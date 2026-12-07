"""Device discovery and authenticated local control endpoints."""

from typing import Any

from fastapi import APIRouter, Query
from pydantic import BaseModel, Field

from app.adapters.lumias_bulma_max import LumiasBulmaMaxAdapter
from app.config import get_settings
from app.services.device_registry import resolve_saved_device
from app.services.secure_store import load_device


router = APIRouter(prefix="/api/device", tags=["device"])


class PropertyWriteRequest(BaseModel):
    name: str = Field(min_length=1, max_length=64)
    value: Any


@router.get("/discover")
async def discover(
    timeout: float | None = Query(default=None, ge=0.2, le=10.0),
    ip: str | None = Query(default=None),
):
    settings = get_settings()
    devices = await LumiasBulmaMaxAdapter.discover(
        timeout or settings.discovery_timeout, target_ip=ip
    )
    return {
        "success": True,
        "connection": "LAN",
        "data": [
            {
                "ip": device.ip,
                "device_id": device.device_id,
                "token_available": device.token_available,
                "model": None,
                "verified": False,
            }
            for device in devices
        ],
        "error": None,
        "note": "Discovery is not proof of model, read or write support.",
    }


@router.get("/saved")
async def saved():
    record = load_device()
    return {
        "success": True,
        "connection": "LAN_ONLY",
        "data": {
            "registered": bool(record),
            "ip": record.get("ip") if record else None,
            "device_id": record.get("device_id") if record else None,
            "model": record.get("model") if record else None,
            "mac": record.get("mac") if record else None,
        },
        "error": None,
    }


@router.get("/status")
async def status():
    adapter, record = await resolve_saved_device()
    if not record:
        return {"success": True, "connection": "LAN_ONLY", "data": {"registered": False}, "error": None}
    if not adapter:
        token_rejected = record.get("auth_state") == "token_rejected"
        return {
            "success": False,
            "connection": "LAN_ONLY",
            "data": {
                "registered": True,
                "reachable": bool(record.get("lan_reachable")) if token_rejected else False,
                "authenticated": not token_rejected,
                "ip": record.get("ip"),
                "model": record.get("model"),
            },
            "error": (
                "Device answered LAN discovery, but the saved local token was rejected or rotated. "
                "A fresh AP pairing is required to capture a usable token."
                if token_rejected
                else "Saved device was not reachable on the active LAN"
            ),
        }
    try:
        state = await adapter.read_properties()
        info = await adapter.connect()
        return {
            "success": True,
            "connection": "LAN_ONLY",
            "data": {"registered": True, "reachable": True, "ip": record.get("ip"), **info, "state": state},
            "error": None,
        }
    except Exception as exc:
        return {"success": False, "connection": "LAN_ONLY", "data": {"registered": True}, "error": type(exc).__name__}


@router.post("/property")
async def write_property(request: PropertyWriteRequest):
    adapter, record = await resolve_saved_device()
    if not adapter or not record:
        return {"success": False, "connection": "LAN_ONLY", "data": None, "error": "No reachable authenticated Lumias device"}
    try:
        result = await adapter.write_property(request.name, request.value)
        return {"success": True, "connection": "LAN_ONLY", "data": result, "error": None}
    except Exception as exc:
        return {"success": False, "connection": "LAN_ONLY", "data": None, "error": type(exc).__name__}
