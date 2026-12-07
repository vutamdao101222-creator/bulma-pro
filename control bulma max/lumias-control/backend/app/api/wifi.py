"""Windows Wi-Fi provisioning AP discovery."""

from fastapi import APIRouter
from pydantic import BaseModel

from app.services.wifi_scanner import connect_to_setup_network, get_wifi_status, scan_wifi_networks


router = APIRouter(prefix="/api/wifi", tags=["wifi"])


class WifiConnectRequest(BaseModel):
    ssid: str


@router.get("/networks")
async def networks():
    return {"success": True, "connection": "WINDOWS_WIFI", "data": scan_wifi_networks(), "error": None}


@router.get("/status")
async def status():
    return {"success": True, "connection": "WINDOWS_WIFI", "data": get_wifi_status(), "error": None}


@router.post("/connect")
async def connect(request: WifiConnectRequest):
    result = connect_to_setup_network(request.ssid)
    return {"success": result["status"] == "requested", "connection": "WINDOWS_WIFI", "data": result, "error": result.get("error")}
