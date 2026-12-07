"""Button platform for Mi Smart Air Purifier Local integration."""
from __future__ import annotations

from homeassistant.components.button import ButtonEntity
from homeassistant.config_entries import ConfigEntry
from homeassistant.const import EntityCategory
from homeassistant.core import HomeAssistant
from homeassistant.helpers.entity_platform import AddEntitiesCallback

from .const import DOMAIN
from .coordinator import MiAirPurifierDataUpdateCoordinator
from .entity import MiAirPurifierEntity


async def async_setup_entry(
    hass: HomeAssistant,
    entry: ConfigEntry,
    async_add_entities: AddEntitiesCallback,
) -> None:
    """Set up Mi Smart Air Purifier button entities."""
    coordinator: MiAirPurifierDataUpdateCoordinator = hass.data[DOMAIN][entry.entry_id]
    async_add_entities([MiAirPurifierResetFilterButton(coordinator)])


class MiAirPurifierResetFilterButton(MiAirPurifierEntity, ButtonEntity):
    """Button to reset purifier filter life."""

    _attr_icon = "mdi:filter-check-outline"
    _attr_entity_category = EntityCategory.CONFIG

    def __init__(self, coordinator: MiAirPurifierDataUpdateCoordinator) -> None:
        """Initialize button entity."""
        super().__init__(coordinator, entity_key="reset_filter_life", name="Reset Filter Life")

    async def async_press(self) -> None:
        """Handle the button press."""
        await self.coordinator.async_reset_filter_life()
