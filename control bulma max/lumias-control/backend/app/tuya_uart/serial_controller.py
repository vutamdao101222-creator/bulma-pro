"""Serial transport for controlling the Bulma Max Tuya MCU UART link."""

from __future__ import annotations

import asyncio
import time
from dataclasses import dataclass
from typing import Any

import serial
from serial.tools import list_ports

from app.errors import CommandFailedError, DeviceOfflineError, PropertyNotSupportedError, ReadTimeoutError
from app.tuya_uart.protocol import (
    CMD_DP_STATUS,
    CMD_QUERY_STATUS,
    DP_DEFINITIONS,
    TuyaDpRecord,
    TuyaProtocolError,
    decode_dp_records,
    encode_control_frame,
    encode_dp_record,
    encode_frame,
    normalize_state,
    parse_frames_from_buffer,
)


@dataclass(frozen=True)
class SerialPortInfo:
    device: str
    description: str
    manufacturer: str | None
    serial_number: str | None


class TuyaSerialController:
    """Open a local COM port and speak as the Tuya Wi-Fi module.

    The supplied SDK documents the module-to-MCU control frame. A PC connected
    to the MCU UART through a 3.3V USB-TTL adapter can therefore issue the same
    DP commands and query the MCU's complete state without cloud access.
    """

    def __init__(self) -> None:
        self._port: str | None = None
        self._baudrate = 9600
        self._timeout = 2.0
        self._lock = asyncio.Lock()

    @property
    def configured(self) -> bool:
        return self._port is not None

    @property
    def port(self) -> str | None:
        return self._port

    @property
    def baudrate(self) -> int:
        return self._baudrate

    @staticmethod
    def list_ports() -> list[SerialPortInfo]:
        return [
            SerialPortInfo(
                device=item.device,
                description=item.description or item.device,
                manufacturer=item.manufacturer,
                serial_number=item.serial_number,
            )
            for item in list_ports.comports()
        ]

    async def configure(self, port: str, baudrate: int = 9600, timeout: float = 2.0) -> dict[str, Any]:
        if not port.strip():
            raise ValueError("serial port is required")
        if baudrate != 9600:
            raise ValueError("Bulma Max Tuya UART is documented at 9600 baud")
        if not 0.2 <= timeout <= 10:
            raise ValueError("serial timeout must be between 0.2 and 10 seconds")
        await asyncio.to_thread(self._probe_port, port, baudrate, timeout)
        self._port = port
        self._baudrate = baudrate
        self._timeout = timeout
        return self.configuration()

    @staticmethod
    def _probe_port(port: str, baudrate: int, timeout: float) -> None:
        try:
            with serial.Serial(port=port, baudrate=baudrate, bytesize=8, parity=serial.PARITY_NONE,
                               stopbits=serial.STOPBITS_ONE, timeout=timeout, write_timeout=timeout):
                return
        except serial.SerialException as exc:
            raise DeviceOfflineError(f"cannot open serial port {port}: {exc}") from exc

    def disconnect(self) -> None:
        self._port = None

    def configuration(self) -> dict[str, Any]:
        return {"configured": self.configured, "port": self._port, "baudrate": self._baudrate, "timeout": self._timeout}

    async def read_state(self) -> dict[str, Any]:
        async with self._lock:
            return await asyncio.to_thread(self._read_state_sync)

    def _read_state_sync(self) -> dict[str, Any]:
        with self._open() as connection:
            connection.write(encode_frame(0x00, CMD_QUERY_STATUS))
            connection.flush()
            frame = self._wait_for_status(connection)
        return {"state": normalize_state(decode_dp_records(frame.data)), "verified": True}

    async def write_property(self, name: str, value: Any) -> dict[str, Any]:
        definition = DP_DEFINITIONS.get(name)
        if definition is None or not definition.writable:
            raise PropertyNotSupportedError(name)
        normalized = self._normalize_value(definition, value)
        async with self._lock:
            return await asyncio.to_thread(self._write_property_sync, definition.dpid, definition.data_type, normalized)

    @staticmethod
    def _normalize_value(definition: Any, value: Any) -> Any:
        if definition.data_type == 0x01:
            if not isinstance(value, bool):
                raise ValueError(f"{definition.name} requires a boolean")
            return value
        if definition.values:
            if isinstance(value, str):
                if value not in definition.values:
                    raise ValueError(f"{definition.name} must be one of {definition.values}")
                return definition.values.index(value)
            if isinstance(value, int) and 0 <= value < len(definition.values):
                return value
            raise ValueError(f"{definition.name} requires a named enum value")
        raise ValueError(f"unsupported writable DP {definition.name}")

    def _write_property_sync(self, dpid: int, data_type: int, value: Any) -> dict[str, Any]:
        record = encode_dp_record(dpid, data_type, value)
        with self._open() as connection:
            connection.write(encode_control_frame([record]))
            connection.flush()
            # The SDK does not define a command ACK. Querying immediately after
            # the command gives an explicit verification path when the MCU is
            # present, while still preserving the exact requested DP frame.
            connection.write(encode_frame(0x00, CMD_QUERY_STATUS))
            connection.flush()
            frame = self._wait_for_status(connection)
        state = normalize_state(decode_dp_records(frame.data))
        definition = next(item for item in DP_DEFINITIONS.values() if item.dpid == dpid)
        returned = state.get(definition.name)
        expected = definition.values[value] if definition.values else value
        if returned != expected:
            raise CommandFailedError(f"UART command was not verified for {definition.name}")
        return {"requested": expected, "verified": True, "value": returned, "state": state}

    def _open(self) -> serial.Serial:
        if not self._port:
            raise DeviceOfflineError("no Tuya UART COM port is configured")
        try:
            return serial.Serial(port=self._port, baudrate=self._baudrate, bytesize=8,
                                 parity=serial.PARITY_NONE, stopbits=serial.STOPBITS_ONE,
                                 timeout=0.05, write_timeout=self._timeout)
        except serial.SerialException as exc:
            raise DeviceOfflineError(f"cannot open serial port {self._port}: {exc}") from exc

    def _wait_for_status(self, connection: serial.Serial):
        buffer = bytearray()
        deadline = time.monotonic() + self._timeout
        while time.monotonic() < deadline:
            chunk = connection.read(max(1, connection.in_waiting))
            if not chunk:
                continue
            buffer.extend(chunk)
            for frame in parse_frames_from_buffer(buffer):
                if frame.command == CMD_DP_STATUS:
                    return frame
        raise ReadTimeoutError("MCU did not report a Tuya DP status frame")
