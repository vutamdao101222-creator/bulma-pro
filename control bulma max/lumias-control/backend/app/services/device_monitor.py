"""Background LAN locator for the registered Lumias device."""

from __future__ import annotations

import logging

from apscheduler.schedulers.asyncio import AsyncIOScheduler

from app.config import get_settings
from app.services.device_registry import refresh_saved_device_location


logger = logging.getLogger(__name__)
_scheduler: AsyncIOScheduler | None = None


async def monitor_registered_device() -> None:
    """Refresh the registered device locator without stopping future cycles."""

    try:
        await refresh_saved_device_location()
    except Exception:
        logger.debug("registered device monitor cycle failed", exc_info=True)


def start_device_monitor() -> AsyncIOScheduler:
    global _scheduler
    if _scheduler and _scheduler.running:
        return _scheduler

    settings = get_settings()
    _scheduler = AsyncIOScheduler()
    _scheduler.add_job(
        monitor_registered_device,
        "interval",
        seconds=max(5.0, settings.poll_interval),
        id="lumias-device-locator",
        replace_existing=True,
        max_instances=1,
        coalesce=True,
    )
    _scheduler.start()
    return _scheduler


def stop_device_monitor() -> None:
    global _scheduler
    if _scheduler and _scheduler.running:
        _scheduler.shutdown(wait=False)
    _scheduler = None
