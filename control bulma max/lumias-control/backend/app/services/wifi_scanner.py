"""Windows Wi-Fi AP discovery and explicit setup-network connection."""

from __future__ import annotations

import html
import locale
import re
import subprocess
import tempfile
from pathlib import Path
from typing import Any


SETUP_SSID_RE = re.compile(r"^(?P<model>[a-z0-9-]+)_(?P<kind>mibt|miap)(?P<suffix>[0-9a-f]{4})$", re.I)


def _run_netsh(args: list[str]) -> tuple[int, str]:
    if __import__("sys").platform != "win32":
        return 1, "Windows WLAN commands are only available on Windows"
    completed = subprocess.run(
        ["netsh", *args],
        capture_output=True,
        encoding=locale.getpreferredencoding(False),
        errors="replace",
        timeout=15,
        check=False,
    )
    return completed.returncode, (completed.stdout + "\n" + completed.stderr).strip()


def classify_setup_ssid(ssid: str) -> dict[str, Any]:
    match = SETUP_SSID_RE.match(ssid.strip())
    if not match:
        return {
            "is_setup_network": False,
            "model_hint": None,
            "setup_kind": None,
            "suffix": None,
            "identification": "UNVERIFIED",
        }
    model_hint = match.group("model")
    return {
        "is_setup_network": True,
        "model_hint": model_hint,
        "setup_kind": match.group("kind").lower(),
        "suffix": match.group("suffix").upper(),
        "identification": "MODEL_SSID_CANDIDATE",
    }


def scan_wifi_networks() -> dict[str, Any]:
    """Read nearby Wi-Fi networks from the Windows WLAN service."""

    code, output = _run_netsh(["wlan", "show", "networks", "mode=bssid"])
    if code != 0:
        lowered = output.lower()
        if "location permission" in lowered or "requires elevation" in lowered:
            return {
                "status": "permission_required",
                "networks": [],
                "error": (
                    "Windows đang chặn đọc danh sách Wi-Fi. Hãy bật Location services "
                    "và chạy backend bằng PowerShell Administrator, rồi bấm Quét Wi-Fi lại."
                ),
            }
        return {"status": "error", "networks": [], "error": output}

    records: list[dict[str, Any]] = []
    current: dict[str, Any] | None = None
    current_bssid: dict[str, Any] | None = None
    for raw_line in output.splitlines():
        line = raw_line.strip()
        ssid_match = re.match(r"SSID\s+\d+\s*:\s*(.*)$", line, re.I)
        if ssid_match:
            current = {
                "ssid": ssid_match.group(1).strip(),
                "signal": None,
                "authentication": None,
                "encryption": None,
                "bssids": [],
            }
            current.update(classify_setup_ssid(current["ssid"]))
            records.append(current)
            current_bssid = None
            continue
        if current is None:
            continue
        bssid_match = re.match(r"BSSID\s+\d+\s*:\s*(.*)$", line, re.I)
        if bssid_match:
            current_bssid = {"bssid": bssid_match.group(1).strip(), "signal": None}
            current["bssids"].append(current_bssid)
            continue
        signal_match = re.match(r"Signal\s*:\s*(\d+)%", line, re.I)
        if signal_match:
            signal = int(signal_match.group(1))
            if current_bssid is not None:
                current_bssid["signal"] = signal
            current["signal"] = max(current["signal"] or 0, signal)
            continue
        auth_match = re.match(r"Authentication\s*:\s*(.*)$", line, re.I)
        if auth_match:
            current["authentication"] = auth_match.group(1).strip()
            continue
        encryption_match = re.match(r"Encryption\s*:\s*(.*)$", line, re.I)
        if encryption_match:
            current["encryption"] = encryption_match.group(1).strip()

    return {"status": "ok", "networks": records, "error": None}


def _setup_profile_xml(ssid: str) -> str:
    safe_ssid = html.escape(ssid, quote=True)
    return f'''<?xml version="1.0"?>
<WLANProfile xmlns="http://www.microsoft.com/networking/WLAN/profile/v1">
  <name>{safe_ssid}</name>
  <SSIDConfig><SSID><name>{safe_ssid}</name></SSID></SSIDConfig>
  <connectionType>ESS</connectionType>
  <connectionMode>manual</connectionMode>
  <MSM><security><authEncryption>
    <authentication>open</authentication>
    <encryption>none</encryption>
    <useOneX>false</useOneX>
  </authEncryption></security></MSM>
</WLANProfile>'''


def connect_to_setup_network(ssid: str) -> dict[str, Any]:
    """Connect only to a detected mibt/miap setup SSID.

    This intentionally does not send router credentials. It only associates
    Windows with the open device AP so a future, verified provisioning protocol
    can be inspected.
    """

    classification = classify_setup_ssid(ssid)
    if not classification["is_setup_network"]:
        return {"status": "rejected", "error": "SSID is not a recognized device setup network"}
    with tempfile.TemporaryDirectory(prefix="lumias-wlan-") as temp_dir:
        profile = Path(temp_dir) / "setup.xml"
        profile.write_text(_setup_profile_xml(ssid), encoding="utf-8")
        add_code, add_output = _run_netsh(["wlan", "add", "profile", f"filename={profile}", "user=current"])
        if add_code != 0:
            return {"status": "error", "error": add_output}
    connect_code, connect_output = _run_netsh(["wlan", "connect", f"name={ssid}"])
    return {
        "status": "requested" if connect_code == 0 else "error",
        "ssid": ssid,
        "output": connect_output,
        "error": None if connect_code == 0 else connect_output,
    }


def get_wifi_status() -> dict[str, Any]:
    """Return the active Windows Wi-Fi association without exposing secrets."""

    code, output = _run_netsh(["wlan", "show", "interfaces"])
    if code != 0:
        return {"status": "error", "ssid": None, "bssid": None, "signal": None, "error": output}

    values: dict[str, Any] = {
        "status": "disconnected",
        "ssid": None,
        "bssid": None,
        "signal": None,
        "error": None,
    }
    for raw_line in output.splitlines():
        line = raw_line.strip()
        for label, key in (("State", "status"), ("SSID", "ssid"), ("BSSID", "bssid"), ("Signal", "signal")):
            match = re.match(rf"{label}\s*:\s*(.*)$", line, re.I)
            if not match:
                continue
            value = match.group(1).strip()
            if key == "signal":
                signal_match = re.match(r"(\d+)%", value)
                values[key] = int(signal_match.group(1)) if signal_match else None
            elif key == "status":
                values[key] = "connected" if value.lower() == "connected" else "disconnected"
            else:
                values[key] = value
            break
    return values
