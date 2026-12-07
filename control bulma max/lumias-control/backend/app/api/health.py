"""Health endpoint."""

from fastapi import APIRouter

router = APIRouter(prefix="/api", tags=["health"])


@router.get("/health")
async def health():
    return {
        "success": True,
        "connection": "LAN_ONLY",
        "data": {"service": "lumias-control", "status": "ok"},
        "error": None,
    }
