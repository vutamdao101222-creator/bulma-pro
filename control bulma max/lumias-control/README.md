# Lumias Control

Independent LAN controller for the Lumias Bulma Max air purifier.

This project does not import `ha_xiaomi_home`, does not embed Xiaomi Home, and
does not call Xiaomi Cloud during normal operation. The device adapter speaks
the small MIoT LAN packet format directly through UDP.

## Current checkpoint

The first checkpoint implements:

- a standalone MIoT LAN packet codec;
- UDP discovery on port `54321`;
- a `LumiasBulmaMaxAdapter` with read/write/verify methods;
- a FastAPI health and discovery endpoint;
- a Windows Wi-Fi setup-AP scanner and explicit AP connection action;
- a local-only pairing wizard that probes UDP `54321` and, only after a
  device token is observed, can send the documented `miIO.config_router`
  request to the device;
- packet-level tests without fake device state.

Actual device discovery and control are **not claimed as verified** until the
diagnostic script is run on the same LAN as the purifier.

## Windows setup

From this directory:

```powershell
uv venv --python 3.11
.\.venv\Scripts\Activate.ps1
uv pip install -r backend\requirements.txt
Copy-Item backend\.env.example backend\.env
```

Run packet tests:

```powershell
\.venv\Scripts\python.exe -m pytest backend\tests -q
```

Run the LAN discovery probe:

```powershell
\.venv\Scripts\python.exe scripts\probe_lan.py
```

If the router shows a candidate device IP, test it directly:

```powershell
\.venv\Scripts\python.exe scripts\probe_lan.py --ip 10.10.11.50
```

Targeted probing distinguishes a blocked broadcast from a device that does not
answer the MIoT hello packet.

Run the backend:

```powershell
\.venv\Scripts\python.exe -m uvicorn app.main:app --app-dir backend --reload --host 127.0.0.1 --port 8000
```

The API is available at `http://127.0.0.1:8000/docs`.

Quick start after installation:

```powershell
.\scripts\start-all.ps1
```

Then open `http://127.0.0.1:5173` and use **Thêm Wi-Fi cho Bulma Max**:

1. Click **Quét Wi-Fi** and look for `nwt-airp-lusair_mibtXXXX`.
2. Click **Kết nối Wi-Fi thiết bị** and wait for Windows to associate.
3. Click **Kiểm tra AP và bắt tay MIoT**.
4. Only if the device answers and a token is captured, enter the home Wi-Fi
   SSID/password and explicitly click **Gửi cấu hình Wi-Fi cho Bulma Max**.

The password is sent only from the local backend to the device AP. It is not
sent to Xiaomi Cloud and is not logged or returned by the API. The current
implementation keeps the pairing token in backend memory only; persistent
encrypted device storage and automatic reconnection to the original Windows
Wi-Fi are still separate hardening tasks.

The frontend shows only hosts observed by the backend scan; it does not
fabricate a Lumias device when the MIoT hello packet is absent.

## Authentication model

The web app does not ask for a Xiaomi account. MIoT LAN packets are encrypted
with the device's local token. If the device does not expose a usable token in
LAN discovery, the token must be provisioned locally in `backend/.env` or the
future device settings screen. Tokens must never be committed or returned by
the API.

```dotenv
LUMIAS_DEVICE_IP=
LUMIAS_DEVICE_ID=
LUMIAS_DEVICE_TOKEN=
```

The current probe intentionally redacts token material. Discovery alone is not
proof that reads or writes work; the next checkpoint must verify a real read,
then a real command followed by a fresh read.
