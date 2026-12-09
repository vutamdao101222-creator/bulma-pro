"""Tuya MCU UART control endpoints."""

from __future__ import annotations

from typing import Any

from fastapi import APIRouter
from pydantic import BaseModel, Field

from app.tuya_uart.protocol import DP_DEFINITIONS
from app.tuya_uart.serial_controller import TuyaSerialController


router = APIRouter(prefix="/api/uart", tags=["tuya-uart"])
controller = TuyaSerialController()


class SerialConnectRequest(BaseModel):
    port: str = Field(min_length=1, max_length=64)
    baudrate: int = Field(default=9600)
    timeout: float = Field(default=2.0, ge=0.2, le=10.0)


class UartPropertyRequest(BaseModel):
    name: str = Field(min_length=1, max_length=64)
    value: Any


@router.get("/ports")
async def ports():
    return {"success": True, "connection": "SERIAL", "data": [item.__dict__ for item in controller.list_ports()], "error": None}


@router.get("/config")
async def config():
    return {
        "success": True,
        "connection": "SERIAL",
        "data": {**controller.configuration(), "datapoints": _datapoints()},
        "error": None,
    }


@router.post("/connect")
async def connect(request: SerialConnectRequest):
    try:
        data = await controller.configure(request.port, request.baudrate, request.timeout)
        return {"success": True, "connection": "SERIAL", "data": data, "error": None}
    except Exception as exc:
        return {"success": False, "connection": "SERIAL", "data": controller.configuration(), "error": str(exc)}


@router.post("/disconnect")
async def disconnect():
    controller.disconnect()
    return {"success": True, "connection": "SERIAL", "data": controller.configuration(), "error": None}


@router.get("/status")
async def status():
    try:
        data = await controller.read_state()
        return {"success": True, "connection": "SERIAL", "data": {**controller.configuration(), **data}, "error": None}
    except Exception as exc:
        return {"success": False, "connection": "SERIAL", "data": controller.configuration(), "error": str(exc)}


@router.post("/property")
async def property_write(request: UartPropertyRequest):
    try:
        data = await controller.write_property(request.name, request.value)
        return {"success": True, "connection": "SERIAL", "data": data, "error": None}
    except Exception as exc:
        return {"success": False, "connection": "SERIAL", "data": None, "error": str(exc)}


def _datapoints() -> list[dict[str, Any]]:
    return [
        {
            "name": item.name,
            "dpid": item.dpid,
            "data_type": item.data_type,
            "writable": item.writable,
            "values": list(item.values),
        }
        for item in DP_DEFINITIONS.values()
    ]
