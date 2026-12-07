"""DataUpdateCoordinator for Mi Smart Air Purifier Local integration."""
from __future__ import annotations

from datetime import timedelta
import logging
from typing import Any

from homeassistant.core import HomeAssistant
from homeassistant.helpers.update_coordinator import DataUpdateCoordinator, UpdateFailed

from .const import (
    AIID_RESET_FILTER_LIFE,
    DEFAULT_SCAN_INTERVAL,
    DOMAIN,
    PIID_ANION,
    PIID_BRIGHTNESS,
    PIID_BUZZER,
    PIID_CHILD_LOCK,
    PIID_DOOR_OPEN,
    PIID_FAN_LEVEL,
    PIID_FAULT,
    PIID_FAVORITE_LEVEL,
    PIID_FAVORITE_SPEED,
    PIID_FILTER_LEFT_TIME,
    PIID_FILTER_LIFE,
    PIID_FILTER_USED_TIME,
    PIID_HUMIDITY,
    PIID_MODE,
    PIID_MOTOR_RPM,
    PIID_PM25,
    PIID_POWER,
    PIID_TEMPERATURE,
    SIID_AIR_PURIFIER,
    SIID_ALARM,
    SIID_CUSTOM,
    SIID_ENVIRONMENT,
    SIID_FILTER,
    SIID_PHYSICAL_LOCK,
    SIID_SCREEN,
)
from .device import MiOTLocalDevice

_LOGGER = logging.getLogger(__name__)

# List of all properties to query in periodic polling
POLL_PROPERTIES: list[dict[str, int]] = [
    # Air Purifier service
    {"siid": SIID_AIR_PURIFIER, "piid": PIID_POWER},
    {"siid": SIID_AIR_PURIFIER, "piid": PIID_FAULT},
    {"siid": SIID_AIR_PURIFIER, "piid": PIID_MODE},
    {"siid": SIID_AIR_PURIFIER, "piid": PIID_FAN_LEVEL},
    {"siid": SIID_AIR_PURIFIER, "piid": PIID_ANION},
    # Environment service
    {"siid": SIID_ENVIRONMENT, "piid": PIID_HUMIDITY},
    {"siid": SIID_ENVIRONMENT, "piid": PIID_PM25},
    {"siid": SIID_ENVIRONMENT, "piid": PIID_TEMPERATURE},
    # Filter service
    {"siid": SIID_FILTER, "piid": PIID_FILTER_LIFE},
    {"siid": SIID_FILTER, "piid": PIID_FILTER_USED_TIME},
    {"siid": SIID_FILTER, "piid": PIID_FILTER_LEFT_TIME},
    # Alarm service
    {"siid": SIID_ALARM, "piid": PIID_BUZZER},
    # Physical Lock (Child Lock) service
    {"siid": SIID_PHYSICAL_LOCK, "piid": PIID_CHILD_LOCK},
    # Screen service
    {"siid": SIID_SCREEN, "piid": PIID_BRIGHTNESS},
    # Custom service
    {"siid": SIID_CUSTOM, "piid": PIID_MOTOR_RPM},
    {"siid": SIID_CUSTOM, "piid": PIID_FAVORITE_SPEED},
    {"siid": SIID_CUSTOM, "piid": PIID_FAVORITE_LEVEL},
    {"siid": SIID_CUSTOM, "piid": PIID_DOOR_OPEN},
]


class MiAirPurifierDataUpdateCoordinator(DataUpdateCoordinator[dict[tuple[int, int], Any]]):
    """Coordinator to manage polling data from the Mi Smart Air Purifier locally."""

    def __init__(
        self,
        hass: HomeAssistant,
        device: MiOTLocalDevice,
        update_interval_sec: int = DEFAULT_SCAN_INTERVAL,
    ) -> None:
        """Initialize the coordinator."""
        super().__init__(
            hass,
            _LOGGER,
            name=f"{DOMAIN}_{device.host}",
            update_interval=timedelta(seconds=update_interval_sec),
        )
        self.device = device
        self._data_cache: dict[tuple[int, int], Any] = {}

    def get_property(self, siid: int, piid: int, default: Any = None) -> Any:
        """Get property value from cached coordinator data."""
        if self.data and (siid, piid) in self.data:
            return self.data[(siid, piid)]
        return self._data_cache.get((siid, piid), default)

    async def _async_update_data(self) -> dict[tuple[int, int], Any]:
        """Fetch latest properties from the local air purifier."""
        try:
            results = await self.device.async_get_properties(POLL_PROPERTIES)
            if not results and not self._data_cache:
                raise UpdateFailed(f"Failed to fetch properties from {self.device.host}")
            
            # Merge with cache to preserve any properties that were missed
            self._data_cache.update(results)
            return dict(self._data_cache)
        except Exception as err:
            raise UpdateFailed(f"Error communicating with {self.device.host}: {err}") from err

    async def async_set_property_optimistic(self, siid: int, piid: int, value: Any) -> bool:
        """Set property on device and optimistically update local state."""
        success = await self.device.async_set_property(siid, piid, value)
        if success:
            self._data_cache[(siid, piid)] = value
            self.async_set_updated_data(dict(self._data_cache))
        return success

    async def async_set_power(self, power: bool) -> bool:
        """Turn air purifier power ON/OFF."""
        return await self.async_set_property_optimistic(SIID_AIR_PURIFIER, PIID_POWER, power)

    async def async_set_mode(self, mode: int) -> bool:
        """Set purifier operation mode (0: Auto, 1: Sleep, 2: Favorite, 3: Fan Level)."""
        return await self.async_set_property_optimistic(SIID_AIR_PURIFIER, PIID_MODE, mode)

    async def async_set_fan_level(self, level: int) -> bool:
        """Set fan speed level (1: Level 1, 2: Level 2, 3: Level 3)."""
        return await self.async_set_property_optimistic(SIID_AIR_PURIFIER, PIID_FAN_LEVEL, level)

    async def async_set_anion(self, enable: bool) -> bool:
        """Enable or disable negative ion generator."""
        return await self.async_set_property_optimistic(SIID_AIR_PURIFIER, PIID_ANION, enable)

    async def async_set_buzzer(self, enable: bool) -> bool:
        """Enable or disable buzzer sound notifications."""
        return await self.async_set_property_optimistic(SIID_ALARM, PIID_BUZZER, enable)

    async def async_set_child_lock(self, enable: bool) -> bool:
        """Enable or disable physical child lock."""
        return await self.async_set_property_optimistic(SIID_PHYSICAL_LOCK, PIID_CHILD_LOCK, enable)

    async def async_set_brightness(self, brightness: int) -> bool:
        """Set screen display brightness (0: Off, 1: Dim, 2: Bright)."""
        return await self.async_set_property_optimistic(SIID_SCREEN, PIID_BRIGHTNESS, brightness)

    async def async_set_favorite_speed(self, speed: int) -> bool:
        """Set favorite motor speed (200..2300 RPM)."""
        return await self.async_set_property_optimistic(SIID_CUSTOM, PIID_FAVORITE_SPEED, speed)

    async def async_set_favorite_level(self, level: int) -> bool:
        """Set favorite coverage level (0..11)."""
        return await self.async_set_property_optimistic(SIID_CUSTOM, PIID_FAVORITE_LEVEL, level)

    async def async_reset_filter_life(self) -> bool:
        """Trigger filter life reset action."""
        success = await self.device.async_call_action(SIID_FILTER, AIID_RESET_FILTER_LIFE)
        if success:
            await self.async_request_refresh()
        return success
