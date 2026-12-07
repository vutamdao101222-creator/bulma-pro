"""Number platform for Mi Smart Air Purifier Local integration."""
from __future__ import annotations

from dataclasses import dataclass
from typing import Awaitable, Callable

from homeassistant.components.number import (
    NumberEntity,
    NumberEntityDescription,
    NumberMode,
)
from homeassistant.config_entries import ConfigEntry
from homeassistant.const import EntityCategory
from homeassistant.core import HomeAssistant
from homeassistant.helpers.entity_platform import AddEntitiesCallback

from .const import (
    DOMAIN,
    PIID_FAVORITE_LEVEL,
    PIID_FAVORITE_SPEED,
    SIID_CUSTOM,
)
from .coordinator import MiAirPurifierDataUpdateCoordinator
from .entity import MiAirPurifierEntity


@dataclass(frozen=True, kw_only=True)
class MiAirPurifierNumberEntityDescription(NumberEntityDescription):
    """Class describing Mi Smart Air Purifier number entities."""

    siid: int
    piid: int
    set_fn: Callable[[MiAirPurifierDataUpdateCoordinator, float], Awaitable[bool]]


NUMBER_DESCRIPTIONS: tuple[MiAirPurifierNumberEntityDescription, ...] = (
    MiAirPurifierNumberEntityDescription(
        key="favorite_speed",
        name="Favorite Speed",
        icon="mdi:fan-speed-1",
        mode=NumberMode.SLIDER,
        native_min_value=200,
        native_max_value=2300,
        native_step=10,
        native_unit_of_measurement="rpm",
        entity_category=EntityCategory.CONFIG,
        siid=SIID_CUSTOM,
        piid=PIID_FAVORITE_SPEED,
        set_fn=lambda coord, val: coord.async_set_favorite_speed(int(val)),
    ),
    MiAirPurifierNumberEntityDescription(
        key="favorite_level",
        name="Favorite Level",
        icon="mdi:numeric",
        mode=NumberMode.SLIDER,
        native_min_value=0,
        native_max_value=11,
        native_step=1,
        entity_category=EntityCategory.CONFIG,
        siid=SIID_CUSTOM,
        piid=PIID_FAVORITE_LEVEL,
        set_fn=lambda coord, val: coord.async_set_favorite_level(int(val)),
    ),
)


async def async_setup_entry(
    hass: HomeAssistant,
    entry: ConfigEntry,
    async_add_entities: AddEntitiesCallback,
) -> None:
    """Set up Mi Smart Air Purifier number entities."""
    coordinator: MiAirPurifierDataUpdateCoordinator = hass.data[DOMAIN][entry.entry_id]
    async_add_entities(
        MiAirPurifierNumber(coordinator, description)
        for description in NUMBER_DESCRIPTIONS
    )


class MiAirPurifierNumber(MiAirPurifierEntity, NumberEntity):
    """Representation of a Mi Smart Air Purifier number slider."""

    entity_description: MiAirPurifierNumberEntityDescription

    def __init__(
        self,
        coordinator: MiAirPurifierDataUpdateCoordinator,
        description: MiAirPurifierNumberEntityDescription,
    ) -> None:
        """Initialize number entity."""
        super().__init__(coordinator, entity_key=description.key, name=description.name)
        self.entity_description = description

    @property
    def native_value(self) -> float | None:
        """Return native value of the number."""
        val = self.coordinator.get_property(
            self.entity_description.siid,
            self.entity_description.piid,
        )
        if val is None:
            return None
        return float(val)

    async def async_set_native_value(self, value: float) -> None:
        """Set new value."""
        await self.entity_description.set_fn(self.coordinator, value)
