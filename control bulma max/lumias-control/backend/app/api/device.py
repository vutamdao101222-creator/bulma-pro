"""Device discovery and authenticated local control endpoints."""

from ipaddress import IPv4Address
from typing import Any

from fastapi import APIRouter, Query
from pydantic import BaseModel, Field

from app.adapters.lumias_bulma_max import MODEL, LumiasBulmaMaxAdapter, LumiasCredentials
from app.config import get_settings
from app.lan.miot_client import MiotLanClient
from app.services.device_registry import refresh_saved_device_location, resolve_saved_device
from app.services.secure_store import load_device, save_device


router = APIRouter(prefix="/api/device", tags=["device"])


class PropertyWriteRequest(BaseModel):
    name: str = Field(min_length=1, max_length=64)
    value: Any


class XiaomiCredentialsImportRequest(BaseModel):
    ip: IPv4Address
    device_id: str = Field(min_length=1, max_length=32)
    token: str = Field(min_length=32, max_length=32, pattern=r"^[0-9a-fA-F]{32}$")
    model: str = Field(default=MODEL, min_length=1, max_length=80)


class LabDiagnoseRequest(BaseModel):
    # Explicit opt-in. If enabled, the adapter writes the current power value
    # back and verifies it; it does not toggle the purifier.
    write_test: bool = False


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


@router.post("/import-xiaomi-token")
async def import_xiaomi_token(request: XiaomiCredentialsImportRequest):
    """Persist Xiaomi Cloud Extractor output and verify the device over LAN."""

    if request.model != MODEL:
        return {
            "success": False,
            "connection": "LAN_ONLY",
            "data": None,
            "error": f"unsupported model; expected {MODEL}",
        }
    record = {
        "ip": str(request.ip),
        "device_id": request.device_id,
        "token": request.token.lower(),
        "model": request.model,
        "token_source": "xiaomi_cloud_tokens_extractor",
        "auth_state": "imported",
    }
    try:
        save_device(record)
    except Exception as exc:
        return {"success": False, "connection": "LAN_ONLY", "data": None, "error": f"credential storage failed: {type(exc).__name__}"}

    adapter = LumiasBulmaMaxAdapter(LumiasCredentials(
        ip=record["ip"], device_id=record["device_id"], token=record["token"]
    ))
    try:
        info = await adapter.connect()
        state = await adapter.read_properties()
        record["auth_state"] = "authenticated"
        save_device(record)
        return {
            "success": True,
            "connection": "LAN_ONLY",
            "data": {"registered": True, "reachable": True, "authenticated": True, "ip": record["ip"], "device_id": record["device_id"], **info, "state": state},
            "error": None,
        }
    except Exception as exc:
        # Keep the credential for a later retry, but never return the token.
        record["auth_state"] = "imported_unverified"
        save_device(record)
        return {
            "success": False,
            "connection": "LAN_ONLY",
            "data": {"registered": True, "reachable": False, "authenticated": False, "ip": record["ip"], "device_id": record["device_id"], "model": record["model"]},
            "error": f"credentials saved, LAN verification failed: {type(exc).__name__}",
        }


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


@router.post("/lab-diagnose")
async def lab_diagnose(request: LabDiagnoseRequest):
    """Probe the same bounded local protocol families used by Xiaomi Home.

    This endpoint is intentionally local-only and never returns credentials.
    It is for diagnosing firmware/API compatibility, not bypassing binding or
    modifying firmware.
    """

    record = await refresh_saved_device_location()
    if not record or not record.get("device_id") or not record.get("token"):
        return {
            "success": False,
            "connection": "LAN_ONLY",
            "data": None,
            "error": "No saved local credentials",
        }

    target_ip = str(record.get("ip") or "")
    hello = next(
        (
            item
            for item in await MiotLanClient.discover(timeout=1.5, target_ip=target_ip)
            if item.device_id == str(record["device_id"])
        ),
        None,
    )
    if hello is None:
        return {
            "success": False,
            "connection": "LAN_ONLY",
            "data": {"ip": target_ip, "device_id": record["device_id"]},
            "error": "Device did not answer MIoT hello",
        }

    candidates: list[tuple[str, str]] = [("stored", str(record["token"]).lower())]
    if hello.token and hello.token.lower() not in {token for _, token in candidates}:
        candidates.append(("hello", hello.token.lower()))

    attempts: list[dict[str, Any]] = []
    for source, token in candidates:
        adapter = LumiasBulmaMaxAdapter(LumiasCredentials(
            ip=hello.ip,
            device_id=str(record["device_id"]),
            token=token,
            device_stamp=hello.stamp,
        ))
        result = await adapter.lab_probe(write_test=request.write_test)
        attempts.append({"token_source": source, **result})
        info = next((check for check in result["checks"] if check["method"] == "miIO.info"), None)
        if info and info.get("ok") and info.get("code") in (0, None):
            if source == "hello":
                record["token"] = token
                record["token_source"] = "lan_hello_lab_probe"
                record["auth_state"] = "authenticated"
                record["stamp"] = hello.stamp
                save_device(record)
            return {
                "success": True,
                "connection": "LAN_ONLY",
                "data": {"ip": hello.ip, "device_id": record["device_id"], "attempts": attempts},
                "error": None,
            }

    return {
        "success": False,
        "connection": "LAN_ONLY",
        "data": {"ip": hello.ip, "device_id": record["device_id"], "attempts": attempts},
        "error": "No tested local token authenticated the MIoT API",
    }
