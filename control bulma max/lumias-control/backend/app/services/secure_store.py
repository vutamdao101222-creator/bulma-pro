"""Windows-user protected storage for local device credentials.

The token is encrypted with Windows DPAPI and can only be decrypted by the
same Windows user profile that created it. It is never returned by an API.
"""

from __future__ import annotations

import ctypes
import json
import os
from ctypes import wintypes
from pathlib import Path
from typing import Any


class _DataBlob(ctypes.Structure):
    _fields_ = [("cbData", wintypes.DWORD), ("pbData", ctypes.POINTER(ctypes.c_char))]


def _protect(data: bytes) -> bytes:
    if os.name != "nt":
        raise RuntimeError("Windows DPAPI is required for local token storage")
    crypt32 = ctypes.windll.crypt32
    kernel32 = ctypes.windll.kernel32
    source = ctypes.create_string_buffer(data)
    source_blob = _DataBlob(len(data), ctypes.cast(source, ctypes.POINTER(ctypes.c_char)))
    target_blob = _DataBlob()
    if not crypt32.CryptProtectData(
        ctypes.byref(source_blob), None, None, None, None, 0, ctypes.byref(target_blob)
    ):
        raise ctypes.WinError()
    try:
        return ctypes.string_at(target_blob.pbData, target_blob.cbData)
    finally:
        kernel32.LocalFree(target_blob.pbData)


def _unprotect(data: bytes) -> bytes:
    if os.name != "nt":
        raise RuntimeError("Windows DPAPI is required for local token storage")
    crypt32 = ctypes.windll.crypt32
    kernel32 = ctypes.windll.kernel32
    source = ctypes.create_string_buffer(data)
    source_blob = _DataBlob(len(data), ctypes.cast(source, ctypes.POINTER(ctypes.c_char)))
    target_blob = _DataBlob()
    if not crypt32.CryptUnprotectData(
        ctypes.byref(source_blob), None, None, None, None, 0, ctypes.byref(target_blob)
    ):
        raise ctypes.WinError()
    try:
        return ctypes.string_at(target_blob.pbData, target_blob.cbData)
    finally:
        kernel32.LocalFree(target_blob.pbData)


def _store_path() -> Path:
    configured_dir = os.environ.get("LUMIAS_DATA_DIR")
    if configured_dir:
        directory = Path(configured_dir)
    else:
        # Keep the encrypted store beside this checkout by default. This also
        # works when the dev server is launched from a restricted shell that
        # cannot create folders below LOCALAPPDATA.
        directory = Path(__file__).resolve().parents[3] / ".data"
    directory.mkdir(parents=True, exist_ok=True)
    return directory / "device.dpapi"


def save_device(record: dict[str, Any]) -> None:
    payload = json.dumps(record, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
    path = _store_path()
    temporary = path.with_suffix(".tmp")
    temporary.write_bytes(_protect(payload))
    temporary.replace(path)


def load_device() -> dict[str, Any] | None:
    path = _store_path()
    if not path.exists():
        return None
    try:
        return json.loads(_unprotect(path.read_bytes()).decode("utf-8"))
    except (OSError, ValueError, TypeError, json.JSONDecodeError):
        return None
