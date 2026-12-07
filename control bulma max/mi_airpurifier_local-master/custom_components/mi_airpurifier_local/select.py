"""Select platform for Mi Smart Air Purifier Local integration."""
from __future__ import annotations

from homeassistant.components.select import SelectEntity
from homeassistant.config_entries import ConfigEntry
from homeassistant.const import EntityCategory
from homeassistant.core import HomeAssistant
from homeassistant.helpers.entity_platform import AddEntitiesCallback

from .const import (
    BRIGHTNESS_MAP,
    BRIGHTNESS_REVERSE_MAP,
    DOMAIN,
    PIID_BRIGHTNESS,
    SIID_SCREEN,
)
from .coordinator import MiAirPurifierDataUpdateCoordinator
from .entity import MiAirPurifierEntity


async def async_setup_entry(
    hass: HomeAssistant,
    entry: ConfigEntry,
    async_add_entities: AddEntitiesCallback,
) -> None:
    """Set up Mi Smart Air Purifier select entities."""
    coordinator: MiAirPurifierDataUpdateCoordinator = hass.data[DOMAIN][entry.entry_id]
    async_add_entities([MiAirPurifierScreenBrightnessSelect(coordinator)])


class MiAirPurifierScreenBrightnessSelect(MiAirPurifierEntity, SelectEntity):
    """Screen brightness select entity."""

    _attr_icon = "mdi:brightness-6"
    _attr_entity_category = EntityCategory.CONFIG
    _attr_options = list(BRIGHTNESS_MAP.values())

    def __init__(self, coordinator: MiAirPurifierDataUpdateCoordinator) -> None:
        """Initialize select entity."""
        super().__init__(coordinator, entity_key="screen_brightness", name="Screen Brightness")

    @property
    def current_option(self) -> str | None:
        """Return current screen brightness option."""
        val = self.coordinator.get_property(SIID_SCREEN, PIID_BRIGHTNESS)
        if val is not None and val in BRIGHTNESS_MAP:
            return BRIGHTNESS_MAP[val]
        return None

    async def async_select_option(self, option: str) -> None:
        """Change the selected screen brightness option."""
        if option in BRIGHTNESS_REVERSE_MAP:
            brightness_int = BRIGHTNESS_REVERSE_MAP[option]
            await self.coordinator.async_set_brightness(brightness_int)
