"""FastAPI application entry point."""

from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.device import router as device_router
from app.api.bluetooth import router as bluetooth_router
from app.api.ble import router as ble_router
from app.api.wifi import router as wifi_router
from app.api.health import router as health_router
from app.api.network import router as network_router
from app.api.pairing import router as pairing_router
from app.api.uart import router as uart_router
from app.services.device_monitor import start_device_monitor, stop_device_monitor


@asynccontextmanager
async def lifespan(_: FastAPI):
    start_device_monitor()
    try:
        yield
    finally:
        stop_device_monitor()


app = FastAPI(title="Lumias Control API", version="0.1.0", lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"],
    allow_credentials=False,
    allow_methods=["GET", "POST", "PUT", "DELETE"],
    allow_headers=["*"],
)
app.include_router(health_router)
app.include_router(device_router)
app.include_router(bluetooth_router)
app.include_router(ble_router)
app.include_router(wifi_router)
app.include_router(network_router)
app.include_router(pairing_router)
app.include_router(uart_router)
