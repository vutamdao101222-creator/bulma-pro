"""Run non-secret Lumias LAN discovery from the project root."""

import asyncio
import argparse
import json
import sys
from pathlib import Path


BACKEND = Path(__file__).resolve().parents[1] / "backend"
sys.path.insert(0, str(BACKEND))

from app.adapters.lumias_bulma_max import LumiasBulmaMaxAdapter  # noqa: E402


async def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument(
        "--ip",
        help="send the hello packet to one known device IP instead of broadcast",
    )
    parser.add_argument("--timeout", type=float, default=2.0)
    args = parser.parse_args()
    devices = await LumiasBulmaMaxAdapter.discover(args.timeout, target_ip=args.ip)
    print(json.dumps([device.__dict__ for device in devices], indent=2))
    if not devices:
        print("No MIoT hello response received; this does not prove the device is absent.")


if __name__ == "__main__":
    asyncio.run(main())
