"""Fan platform for Mi Smart Air Purifier Local integration."""
from __future__ import annotations

import math
from typing import Any

from homeassistant.components.fan import (
    FanEntity,
    FanEntityFeature,
)
from homeassistant.config_entries import ConfigEntry
from homeassistant.core import HomeAssistant
from homeassistant.helpers.entity_platform import AddEntitiesCallback
from homeassistant.util.percentage import (
    percentage_to_ranged_value,
    ranged_value_to_percentage,
)

from .const import (
    DOMAIN,
    MODE_AUTO,
    MODE_FAN_LEVEL,
    MODE_FAVORITE,
    MODE_SLEEP,
    PIID_FAN_LEVEL,
    PIID_MODE,
    PIID_POWER,
    PRESET_AUTO,
    PRESET_FAVORITE,
    PRESET_LEVEL_1,
    PRESET_LEVEL_2,
    PRESET_LEVEL_3,
    PRESET_MODES,
    PRESET_SLEEP,
    SIID_AIR_PURIFIER,
)
from .coordinator import MiAirPurifierDataUpdateCoordinator
from .entity import MiAirPurifierEntity

SPEED_RANGE = (1, 3)  # Fan Level 1, 2, 3


async def async_setup_entry(
    hass: HomeAssistant,
    entry: ConfigEntry,
    async_add_entities: AddEntitiesCallback,
) -> None:
    """Set up Mi Smart Air Purifier fan entity."""
    coordinator: MiAirPurifierDataUpdateCoordinator = hass.data[DOMAIN][entry.entry_id]
    async_add_entities([MiAirPurifierFan(coordinator)])


class MiAirPurifierFan(MiAirPurifierEntity, FanEntity):
    """Mi Smart Air Purifier fan entity."""

    _attr_preset_modes = PRESET_MODES
    _attr_speed_count = 3
    _attr_supported_features = (
        FanEntityFeature.TURN_ON
        | FanEntityFeature.TURN_OFF
        | FanEntityFeature.PRESET_MODE
        | FanEntityFeature.SET_SPEED
    )

    def __init__(self, coordinator: MiAirPurifierDataUpdateCoordinator) -> None:
        """Initialize the fan entity."""
        super().__init__(coordinator, entity_key="air_purifier", name=None)
        # None name ensures it takes the device name as the main entity

    @property
    def is_on(self) -> bool:
        """Return true if device is on."""
        return bool(self.coordinator.get_property(SIID_AIR_PURIFIER, PIID_POWER, False))

    @property
    def preset_mode(self) -> str | None:
        """Return current preset mode."""
        if not self.is_on:
            return None
        
        mode = self.coordinator.get_property(SIID_AIR_PURIFIER, PIID_MODE)
        fan_level = self.coordinator.get_property(SIID_AIR_PURIFIER, PIID_FAN_LEVEL)

        if mode == MODE_AUTO:
            return PRESET_AUTO
        if mode == MODE_SLEEP:
            return PRESET_SLEEP
        if mode == MODE_FAVORITE:
            return PRESET_FAVORITE
        if mode == MODE_FAN_LEVEL or mode == 3:
            if fan_level == 1:
                return PRESET_LEVEL_1
            if fan_level == 2:
                return PRESET_LEVEL_2
            if fan_level == 3:
                return PRESET_LEVEL_3
            return PRESET_LEVEL_1
        
        return None

    @property
    def percentage(self) -> int | None:
        """Return current speed percentage."""
        if not self.is_on:
            return 0
        
        mode = self.coordinator.get_property(SIID_AIR_PURIFIER, PIID_MODE)
        fan_level = self.coordinator.get_property(SIID_AIR_PURIFIER, PIID_FAN_LEVEL)

        if (mode == MODE_FAN_LEVEL or mode == 3) and fan_level in (1, 2, 3):
            return ranged_value_to_percentage(SPEED_RANGE, fan_level)
        
        return None

    async def async_turn_on(
        self,
        percentage: int | None = None,
        preset_mode: str | None = None,
        **kwargs: Any,
    ) -> None:
        """Turn the air purifier on."""
        if not self.is_on:
            await self.coordinator.async_set_power(True)

        if preset_mode is not None:
            await self.async_set_preset_mode(preset_mode)
        elif percentage is not None:
            await self.async_set_percentage(percentage)

    async def async_turn_off(self, **kwargs: Any) -> None:
        """Turn the air purifier off."""
        await self.coordinator.async_set_power(False)

    async def async_set_preset_mode(self, preset_mode: str) -> None:
        """Set purifier preset mode."""
        if not self.is_on:
            await self.coordinator.async_set_power(True)

        mode_str = str(preset_mode).lower().strip()
        if mode_str in ("auto", "0"):
            await self.coordinator.async_set_mode(MODE_AUTO)
        elif mode_str in ("sleep", "silent", "1"):
            await self.coordinator.async_set_mode(MODE_SLEEP)
        elif mode_str in ("favorite", "manual", "2"):
            await self.coordinator.async_set_mode(MODE_FAVORITE)
        elif "1" in mode_str:
            await self.coordinator.async_set_fan_level(1)
            await self.coordinator.async_set_mode(MODE_FAN_LEVEL)
        elif "2" in mode_str:
            await self.coordinator.async_set_fan_level(2)
            await self.coordinator.async_set_mode(MODE_FAN_LEVEL)
        elif "3" in mode_str:
            await self.coordinator.async_set_fan_level(3)
            await self.coordinator.async_set_mode(MODE_FAN_LEVEL)

    async def async_set_percentage(self, percentage: int) -> None:
        """Set fan speed percentage."""
        if percentage == 0:
            await self.async_turn_off()
            return

        if not self.is_on:
            await self.coordinator.async_set_power(True)

        speed_level = math.ceil(percentage_to_ranged_value(SPEED_RANGE, percentage))
        speed_level = max(1, min(3, speed_level))
        
        await self.coordinator.async_set_fan_level(speed_level)
        await self.coordinator.async_set_mode(MODE_FAN_LEVEL)
