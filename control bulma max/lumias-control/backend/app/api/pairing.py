"""Local-only first-time device onboarding endpoints."""

from typing import Optional

from fastapi import APIRouter
from pydantic import BaseModel, Field

from app.services.pairing import pairing_status, probe_setup_device, provision_router


router = APIRouter(prefix="/api/pairing", tags=["pairing"])


class PairingProbeRequest(BaseModel):
    setup_ssid: str = Field(min_length=1, max_length=128)
    target_ip: Optional[str] = None
    timeout: float = Field(default=3.0, ge=0.5, le=10.0)


class RouterProvisionRequest(BaseModel):
    session_id: str = Field(min_length=16, max_length=64)
    ssid: str = Field(min_length=1, max_length=128)
    password: str = Field(min_length=1, max_length=128)
    timezone: str = Field(default="Asia/Bangkok", max_length=64)


@router.get("/status")
async def status():
    return {"success": True, "connection": "LAN_ONLY", "data": pairing_status(), "error": None}


@router.post("/probe")
async def probe(request: PairingProbeRequest):
    data = await probe_setup_device(
        setup_ssid=request.setup_ssid,
        timeout=request.timeout,
        target_ip=request.target_ip,
    )
    return {
        "success": data["status"] in {"ready", "unverified"},
        "connection": "LAN_ONLY",
        "data": data,
        "error": None if data["status"] in {"ready", "unverified"} else data.get("message"),
    }


@router.post("/provision")
async def provision(request: RouterProvisionRequest):
    data = await provision_router(
        session_id=request.session_id,
        ssid=request.ssid,
        password=request.password,
        timezone=request.timezone,
    )
    return {
        "success": data["status"] in {"sent", "sent_unconfirmed"},
        "connection": "LAN_ONLY",
        "data": data,
        "error": None if data["status"] in {"sent", "sent_unconfirmed"} else data.get("message"),
    }
