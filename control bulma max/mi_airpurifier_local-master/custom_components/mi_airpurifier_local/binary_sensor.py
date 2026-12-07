"""Binary sensor platform for Mi Smart Air Purifier Local integration."""
from __future__ import annotations

from dataclasses import dataclass
from typing import Callable

from homeassistant.components.binary_sensor import (
    BinarySensorDeviceClass,
    BinarySensorEntity,
    BinarySensorEntityDescription,
)
from homeassistant.config_entries import ConfigEntry
from homeassistant.const import EntityCategory
from homeassistant.core import HomeAssistant
from homeassistant.helpers.entity_platform import AddEntitiesCallback

from .const import (
    DOMAIN,
    PIID_DOOR_OPEN,
    PIID_FAULT,
    PIID_FILTER_LIFE,
    SIID_AIR_PURIFIER,
    SIID_CUSTOM,
    SIID_FILTER,
)
from .coordinator import MiAirPurifierDataUpdateCoordinator
from .entity import MiAirPurifierEntity


@dataclass(frozen=True, kw_only=True)
class MiAirPurifierBinarySensorEntityDescription(BinarySensorEntityDescription):
    """Class describing Mi Smart Air Purifier binary sensor entities."""

    is_on_fn: Callable[[MiAirPurifierDataUpdateCoordinator], bool | None]


BINARY_SENSOR_DESCRIPTIONS: tuple[MiAirPurifierBinarySensorEntityDescription, ...] = (
    MiAirPurifierBinarySensorEntityDescription(
        key="door_open",
        name="Door / Grille Open",
        device_class=BinarySensorDeviceClass.DOOR,
        entity_category=EntityCategory.DIAGNOSTIC,
        is_on_fn=lambda coord: bool(coord.get_property(SIID_CUSTOM, PIID_DOOR_OPEN, False)),
    ),
    MiAirPurifierBinarySensorEntityDescription(
        key="filter_problem",
        name="Filter Problem",
        device_class=BinarySensorDeviceClass.PROBLEM,
        entity_category=EntityCategory.DIAGNOSTIC,
        is_on_fn=lambda coord: (
            coord.get_property(SIID_AIR_PURIFIER, PIID_FAULT) == 4
            or (
                coord.get_property(SIID_FILTER, PIID_FILTER_LIFE) is not None
                and coord.get_property(SIID_FILTER, PIID_FILTER_LIFE) <= 0
            )
        ),
    ),
)


async def async_setup_entry(
    hass: HomeAssistant,
    entry: ConfigEntry,
    async_add_entities: AddEntitiesCallback,
) -> None:
    """Set up Mi Smart Air Purifier binary sensor entities."""
    coordinator: MiAirPurifierDataUpdateCoordinator = hass.data[DOMAIN][entry.entry_id]
    async_add_entities(
        MiAirPurifierBinarySensor(coordinator, description)
        for description in BINARY_SENSOR_DESCRIPTIONS
    )


class MiAirPurifierBinarySensor(MiAirPurifierEntity, BinarySensorEntity):
    """Representation of a Mi Smart Air Purifier binary sensor."""

    entity_description: MiAirPurifierBinarySensorEntityDescription

    def __init__(
        self,
        coordinator: MiAirPurifierDataUpdateCoordinator,
        description: MiAirPurifierBinarySensorEntityDescription,
    ) -> None:
        """Initialize binary sensor entity."""
        super().__init__(coordinator, entity_key=description.key, name=description.name)
        self.entity_description = description

    @property
    def is_on(self) -> bool | None:
        """Return true if binary sensor is on."""
        return self.entity_description.is_on_fn(self.coordinator)
