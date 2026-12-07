"""LAN scan endpoints used by the device picker dashboard."""

from fastapi import APIRouter, HTTPException, Query

from app.services.network_scanner import get_local_interfaces, scan_local_network


router = APIRouter(prefix="/api/network", tags=["network"])


@router.get("/interfaces")
async def interfaces():
    return {
        "success": True,
        "connection": "LAN",
        "data": [item.__dict__ for item in get_local_interfaces()],
        "error": None,
    }


@router.post("/scan")
async def scan(max_hosts: int = Query(default=512, ge=16, le=512)):
    try:
        data = await scan_local_network(max_hosts=max_hosts)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    return {
        "success": True,
        "connection": "LAN",
        "data": data,
        "error": None,
    }
