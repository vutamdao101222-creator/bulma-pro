"""Local-only Bulma Max onboarding.

The service intentionally keeps the token in memory for the current pairing
attempt. It never sends credentials to Xiaomi services and never returns the
token to the browser. The AP flow is only considered usable after the device
answers the MIoT hello probe with a non-empty token.
"""

from __future__ import annotations

import time
import uuid
import asyncio
from dataclasses import dataclass
from typing import Any

from app.errors import ReadTimeoutError
from app.adapters.lumias_bulma_max import LumiasBulmaMaxAdapter, LumiasCredentials
from app.lan.miot_client import MiotLanClient
from app.services.secure_store import save_device
from app.services.wifi_scanner import classify_setup_ssid, get_wifi_status


@dataclass
class PairingSession:
    session_id: str
    setup_ssid: str
    device_ip: str
    device_id: str
    token: str
    setup_token: str
    device_stamp: int
    stage: str
    model: str | None = None
    device_uid: int | None = None
    device_mac: str | None = None
    storage_error: str | None = None
    last_device_code: int | None = None
    last_result_summary: Any = None
    verification: str = "not_checked"
    created_at: float = 0.0


_session: PairingSession | None = None


def _valid_token(value: Any) -> str | None:
    if not isinstance(value, str) or len(value) != 32:
        return None
    try:
        raw = bytes.fromhex(value)
    except ValueError:
        return None
    if raw in (b"\x00" * 16, b"\xff" * 16):
        return None
    return value.lower()


async def _capture_transition_token(session: PairingSession, seconds: float = 4.0) -> bool:
    """Best-effort capture during AP -> STA token rotation.

    Some OT firmware rotates the local token immediately after accepting
    ``miIO.config_router``. If the firmware briefly answers ``miIO.info`` on
    the setup AP during that transition, its response can contain the new
    token. This is deliberately bounded and local-only; failure is reported
    honestly and never treated as proof of control support.
    """

    deadline = time.monotonic() + seconds
    while time.monotonic() < deadline:
        try:
            hello = await MiotLanClient.discover(
                timeout=0.35, target_ip=session.device_ip
            )
            matching = next(
                (item for item in hello if item.device_id == session.device_id),
                None,
            )
            stamp = matching.stamp if matching else session.device_stamp
            response = await MiotLanClient(
                ip=session.device_ip,
                device_id=session.device_id,
                token=session.setup_token,
                timeout=0.45,
                device_stamp=stamp,
            ).request("miIO.info", [])
            result = response.get("result") if isinstance(response, dict) else None
            candidate = _valid_token(result.get("token")) if isinstance(result, dict) else None
            if candidate and candidate != session.setup_token.lower():
                session.token = candidate
                session.device_stamp = stamp
                return True
        except Exception:
            pass
        await asyncio.sleep(0.12)
    return False


def _public_session(session: PairingSession | None) -> dict[str, Any]:
    if session is None:
        return {"active": False, "stage": "idle"}
    return {
        "active": True,
        "session_id": session.session_id,
        "setup_ssid": session.setup_ssid,
        "device_ip": session.device_ip,
        "device_id": session.device_id,
        "stage": session.stage,
        "model": session.model,
        "device_uid": session.device_uid,
        "device_mac": session.device_mac,
        "storage_error": session.storage_error,
        "last_device_code": session.last_device_code,
        "last_result_summary": session.last_result_summary,
        "verification": session.verification,
        "token_captured": bool(session.token),
        "created_at": session.created_at,
    }


def _persist_session_credentials(session: PairingSession) -> str | None:
    try:
        save_device({
            "ip": session.device_ip,
            "device_id": session.device_id,
            "token": session.token,
            "model": session.model,
            "mac": session.device_mac,
                "stamp": session.device_stamp,
        })
        return None
    except Exception as exc:  # Storage failure must be visible, not fatal to AP setup.
        return type(exc).__name__


async def probe_setup_device(
    *, setup_ssid: str, timeout: float = 3.0, target_ip: str | None = None
) -> dict[str, Any]:
    """Probe the device AP and retain a token only in the backend memory."""

    classification = classify_setup_ssid(setup_ssid)
    if not classification["is_setup_network"]:
        return {
            "status": "rejected",
            "stage": "invalid_setup_ssid",
            "message": "SSID is not a recognized Lumias/Xiaomi-style setup AP.",
            "data": None,
        }

    wifi = get_wifi_status()
    # Some Windows installations require elevation for `show interfaces`.
    # In that case continue with the UDP probe instead of blocking onboarding;
    # the probe itself is the authoritative AP check.
    if wifi.get("status") == "disconnected" or (
        wifi.get("status") == "connected" and wifi.get("ssid") != setup_ssid
    ):
        return {
            "status": "needs_connection",
            "stage": "connect_to_setup_ap",
            "message": "Connect Windows to the selected device Wi-Fi first.",
            "wifi": wifi,
            "data": None,
        }

    devices = await MiotLanClient.discover(timeout=timeout, target_ip=target_ip)
    if not devices:
        return {
            "status": "no_response",
            "stage": "miot_hello_timeout",
            "message": "The device AP did not answer the MIoT hello probe.",
            "wifi": wifi,
            "data": None,
        }

    device = devices[0]
    if not device.token:
        return {
            "status": "unsupported",
            "stage": "token_unavailable",
            "message": "The device answered discovery but did not expose a local token.",
            "wifi": wifi,
            "data": {"ip": device.ip, "device_id": device.device_id},
        }

    global _session
    _session = PairingSession(
        session_id=uuid.uuid4().hex,
        setup_ssid=setup_ssid,
        device_ip=device.ip,
        device_id=device.device_id,
        token=device.token,
        setup_token=device.token,
        device_stamp=device.stamp,
        stage="token_captured",
        created_at=time.time(),
    )

    # Read-only verification. Some AP firmware does not implement miIO.info;
    # in that case the token is still retained, but provisioning is reported
    # as unverified instead of being presented as a supported control path.
    try:
        response = await MiotLanClient(
            ip=device.ip,
            device_id=device.device_id,
            token=device.token,
            timeout=timeout,
            device_stamp=device.stamp,
        ).request("miIO.info", [])
        result = response.get("result") if isinstance(response, dict) else None
        if isinstance(result, dict):
            _session.model = result.get("model")
            raw_uid = result.get("uid")
            _session.device_uid = raw_uid if isinstance(raw_uid, int) else None
            raw_mac = result.get("mac")
            _session.device_mac = raw_mac if isinstance(raw_mac, str) else None
            reported_token = result.get("token")
            if isinstance(reported_token, str):
                try:
                    candidate_token = bytes.fromhex(reported_token)
                except ValueError:
                    candidate_token = b""
                if len(candidate_token) == 16 and candidate_token not in (b"\x00" * 16, b"\xff" * 16):
                    _session.token = reported_token.lower()
            _session.verification = "miot_info_ok"
            _session.stage = "ready_for_wifi"

            # A successful miIO.info proves authentication, but not that this
            # model accepts the MIoT property API. Perform a read-only control
            # check while the AP token is still available; never return the
            # token or any secret material to the browser.
            try:
                adapter = LumiasBulmaMaxAdapter(
                    LumiasCredentials(
                        ip=_session.device_ip,
                        device_id=_session.device_id,
                        token=_session.token,
                        device_stamp=_session.device_stamp,
                    )
                )
                state = await adapter.read_properties()
                summary: dict[str, Any] = {
                    "control_read_ok": True,
                    "properties": sorted(key for key in state if not key.startswith("_")),
                }
                if "power" in state:
                    # Idempotent write: keep the current power value and verify
                    # the setter path without changing the purifier state.
                    await adapter.write_property("power", state["power"], verify=True)
                    summary["control_write_ok"] = True
                    _session.verification = "miot_control_read_write_ok"
                else:
                    summary["control_write_ok"] = False
                    _session.verification = "miot_control_read_ok"
                _session.last_result_summary = summary
            except Exception as control_exc:
                _session.verification = f"miot_control_test_failed:{type(control_exc).__name__}"
                _session.last_result_summary = {
                    "control_read_ok": False,
                    "error": type(control_exc).__name__,
                }
        else:
            _session.verification = "miot_info_rejected"
            _session.stage = "token_captured_unverified"
    except Exception as exc:  # Device-specific AP firmware may reject miIO.info.
        _session.verification = f"miot_info_error:{type(exc).__name__}"
        _session.stage = "token_captured_unverified"

    # Persist immediately after the token is captured, before the device may
    # leave its setup AP. This makes a backend restart safe between probing and
    # router provisioning.
    _session.storage_error = _persist_session_credentials(_session)

    return {
        "status": "ready" if _session.stage == "ready_for_wifi" else "unverified",
        "stage": _session.stage,
        "message": (
            "Device answered and MIoT read/write control passed without Xiaomi Cloud."
            if _session.verification == "miot_control_read_write_ok"
            else "Device answered and the MIoT read test passed without Xiaomi Cloud."
            if _session.verification == "miot_control_read_ok"
            else "Device answered and a local token was captured."
            if _session.stage == "ready_for_wifi"
            else "A token was captured, but the device did not confirm miIO.info."
        ),
        "wifi": wifi,
        "data": _public_session(_session),
    }


async def provision_router(
    *, session_id: str, ssid: str, password: str, timezone: str = "Asia/Bangkok"
) -> dict[str, Any]:
    """Send the documented local AP router configuration command.

    No account identity or cloud credential is used. The unbound uid=0 form is
    used for the local-only attempt. Firmware that requires account binding
    may reject this command; that is surfaced to the user instead of hidden.
    """

    if not ssid.strip() or not password:
        return {"status": "rejected", "stage": "invalid_credentials", "message": "Wi-Fi SSID and password are required."}
    if _session is None or _session.session_id != session_id:
        return {"status": "rejected", "stage": "session_expired", "message": "The pairing session is no longer available."}
    if not _session.token:
        return {"status": "rejected", "stage": "token_unavailable", "message": "No local device token is available."}

    params = {
        # Reuse only the uid reported by the device. If it reports no uid,
        # zero is the unbound local attempt; no account identity is invented.
        "uid": _session.device_uid or 0,
        "ssid": ssid.strip(),
        "passwd": password,
        "gmt_offset": 7 * 3600,
        "tz": timezone,
        "country_domain": "",
        "config_type": "app",
    }

    try:
        response = await MiotLanClient(
            ip=_session.device_ip,
            device_id=_session.device_id,
            token=_session.setup_token,
            device_stamp=_session.device_stamp,
        ).request("miIO.config_router", params)
    except ReadTimeoutError:
        # A setup-mode device can switch away from its AP immediately after
        # accepting this command, so a missing ACK is ambiguous rather than a
        # confirmed rejection.
        token_updated = await _capture_transition_token(_session)
        _session.stage = "wifi_config_sent_no_ack"
        storage_error = _persist_session_credentials(_session)
        _session.storage_error = storage_error
        return {
            "status": "sent_unconfirmed",
            "stage": _session.stage,
            "message": (
                "Wi-Fi configuration was sent. The device may have left the setup AP before replying."
                + (" A new local token was captured during the transition." if token_updated else "")
            ),
            "token_updated_during_transition": token_updated,
            "storage_error": storage_error,
        }
    except Exception as exc:
        return {
            "status": "error",
            "stage": "config_request_failed",
            "message": f"The device did not accept the local configuration request: {type(exc).__name__}.",
        }

    result = response.get("result") if isinstance(response, dict) else None
    code = response.get("code") if isinstance(response, dict) else None
    _session.last_device_code = code if isinstance(code, int) else None
    if isinstance(result, (str, int, float, bool)) or result is None:
        _session.last_result_summary = result
    elif isinstance(result, list) and all(isinstance(item, (str, int, float, bool)) or item is None for item in result):
        _session.last_result_summary = result
    elif isinstance(result, dict):
        _session.last_result_summary = {"type": "object", "keys": sorted(result.keys())}
    else:
        _session.last_result_summary = {"type": type(result).__name__}
    result_failed = (
        (isinstance(result, (int, str)) and result not in (0, "ok"))
        or (isinstance(result, list) and any(item not in (0, "ok", None) for item in result))
    )
    if code not in (None, 0) or result_failed:
        _session.stage = "wifi_config_rejected"
        return {
            "status": "rejected",
            "stage": _session.stage,
            "message": f"The device rejected Wi-Fi configuration (code={code}, result={_session.last_result_summary}). It may require its official binding flow.",
            "device_code": code,
            "result_summary": _session.last_result_summary,
        }

    # A few firmware versions rotate the token at the AP -> STA boundary and
    # expose it only for a short transition window. Try to catch it before
    # persisting the credential that will be used for normal LAN control.
    token_updated = await _capture_transition_token(_session)
    _session.stage = "wifi_config_sent"
    storage_error = _persist_session_credentials(_session)
    _session.storage_error = storage_error
    return {
        "status": "sent",
        "stage": _session.stage,
        "message": "Wi-Fi configuration was sent locally. The device may restart its network now.",
        "device_code": code,
        "token_updated_during_transition": token_updated,
        "storage_error": storage_error,
    }


def pairing_status() -> dict[str, Any]:
    return {"session": _public_session(_session), "wifi": get_wifi_status()}


def active_setup_ip() -> str | None:
    """Return the temporary AP address while onboarding is in progress."""

    if _session and _session.stage in {
        "token_captured",
        "token_captured_unverified",
        "ready_for_wifi",
        "wifi_config_sent",
        "wifi_config_sent_no_ack",
    }:
        return _session.device_ip
    return None
