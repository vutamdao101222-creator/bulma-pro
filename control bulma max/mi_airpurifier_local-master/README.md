# Mi Smart Air Purifier 4 (Local Integration for Home Assistant)

[![hacs_badge](https://img.shields.io/badge/HACS-Custom-41BDF5.svg)](https://github.com/hacs/default)
[![GitHub Release](https://img.shields.io/github/v/release/niikhill/mi_airpurifier_local?color=blue)](https://github.com/niikhill/mi_airpurifier_local/releases)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)

A lightweight, high-performance, **100% local** Home Assistant custom integration for the **Xiaomi Mi Smart Air Purifier 4** (`zhimi.airp.mb5` and compatible models).

No cloud dependency, no latency, no token expiration issues — communicates directly over your local WiFi network via encrypted UDP on port `54321` with sub-second (~100–200ms) response times.

---

## Features

- ⚡ **100% Local Communication**: Direct async UDP communication with device token encryption.
- 🔍 **Automatic LAN Discovery**: Finds air purifiers automatically on your local network.
- 💨 **Complete Fan Control**: Power on/off, speed percentages (33%, 66%, 100%), and preset modes (`Auto`, `Sleep`, `Favorite`, `Level 1`, `Level 2`, `Level 3`).
- 📊 **Real-time Telemetry & Diagnostics**:
  - PM2.5 Air Quality (`μg/m³`)
  - Relative Humidity (`%`)
  - Temperature (`°C`)
  - Filter Life Level (`%`)
  - Filter Days Remaining (`days`)
  - Filter Used Hours (`hours`)
  - Motor Speed (`RPM`)
  - System Fault Status
- 🛡️ **Switches & Configuration**:
  - Negative Ion (Anion / Ionizer)
  - Buzzer / Sound Feedback Toggle
  - Child Lock (Physical controls lock)
  - Screen Brightness Selector (`Off`, `Dim`, `Bright`)
  - Favorite Speed Slider (`200..2300 RPM`)
  - Favorite Level Slider (`0..11`)
- 🔘 **Actions**: Reset Filter Life button.
- 🚀 **Zero Heavy Dependencies**: Pure async Python using Home Assistant core libraries.

---

## Supported Devices

- **Xiaomi Smart Air Purifier 4** (`zhimi.airp.mb5`)
- Compatible with other MiOT Air Purifier models using the standard Air Purifier Spec (`urn:miot-spec-v2:device:air-purifier:0000A007:*`).

---

## Installation

### Method 1: Via HACS (Recommended)

1. Open **HACS** in Home Assistant.
2. Click the three dots in the top-right corner and select **Custom repositories**.
3. Add your repository URL: `https://github.com/niikhill/mi_airpurifier_local` with category **Integration**.
4. Click **Install**.
5. Restart Home Assistant.

### Method 2: Manual Installation

1. Download the latest release from the [Releases](https://github.com/niikhill/mi_airpurifier_local/releases) page.
2. Copy the `custom_components/mi_airpurifier_local` directory into your Home Assistant `<config>/custom_components/` folder.
3. Restart Home Assistant.

---

## Configuration

1. In Home Assistant, go to **Settings** → **Devices & Services**.
2. Click **Add Integration** and search for **Mi Smart Air Purifier (Local)**.
3. The integration will automatically discover purifiers on your local network. Select your device (or choose Manual Entry).
4. Enter the **32-character hexadecimal token** of your device.
5. Click **Submit**.

> **Tip:** You can adjust the polling frequency (5 to 60 seconds) at any time by clicking **Configure** on the integration card.

---

## How to Get Your Device Token

To get the 32-character hex token from your Xiaomi account:

1. Use the popular open-source [Xiaomi Cloud Tokens Extractor](https://github.com/PiotrMachowski/Xiaomi-cloud-tokens-extractor).
2. Run the tool and log in with your Xiaomi / Mi Home account.
3. Locate your Air Purifier in the list and copy the **IP** and **Token**.

---

## License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.
