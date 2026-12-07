"""Switch platform for Mi Smart Air Purifier Local integration."""
from __future__ import annotations

from dataclasses import dataclass
from typing import Any, Awaitable, Callable

from homeassistant.components.switch import SwitchEntity, SwitchEntityDescription
from homeassistant.config_entries import ConfigEntry
from homeassistant.const import EntityCategory
from homeassistant.core import HomeAssistant
from homeassistant.helpers.entity_platform import AddEntitiesCallback

from .const import (
    DOMAIN,
    PIID_ANION,
    PIID_BUZZER,
    PIID_CHILD_LOCK,
    SIID_AIR_PURIFIER,
    SIID_ALARM,
    SIID_PHYSICAL_LOCK,
)
from .coordinator import MiAirPurifierDataUpdateCoordinator
from .entity import MiAirPurifierEntity


@dataclass(frozen=True, kw_only=True)
class MiAirPurifierSwitchEntityDescription(SwitchEntityDescription):
    """Class describing Mi Smart Air Purifier switch entities."""

    siid: int
    piid: int
    turn_on_fn: Callable[[MiAirPurifierDataUpdateCoordinator], Awaitable[bool]]
    turn_off_fn: Callable[[MiAirPurifierDataUpdateCoordinator], Awaitable[bool]]


SWITCH_DESCRIPTIONS: tuple[MiAirPurifierSwitchEntityDescription, ...] = (
    MiAirPurifierSwitchEntityDescription(
        key="anion",
        name="Negative Ion",
        icon="mdi:atom",
        siid=SIID_AIR_PURIFIER,
        piid=PIID_ANION,
        turn_on_fn=lambda coord: coord.async_set_anion(True),
        turn_off_fn=lambda coord: coord.async_set_anion(False),
    ),
    MiAirPurifierSwitchEntityDescription(
        key="buzzer",
        name="Buzzer",
        icon="mdi:volume-high",
        entity_category=EntityCategory.CONFIG,
        siid=SIID_ALARM,
        piid=PIID_BUZZER,
        turn_on_fn=lambda coord: coord.async_set_buzzer(True),
        turn_off_fn=lambda coord: coord.async_set_buzzer(False),
    ),
    MiAirPurifierSwitchEntityDescription(
        key="child_lock",
        name="Child Lock",
        icon="mdi:lock",
        entity_category=EntityCategory.CONFIG,
        siid=SIID_PHYSICAL_LOCK,
        piid=PIID_CHILD_LOCK,
        turn_on_fn=lambda coord: coord.async_set_child_lock(True),
        turn_off_fn=lambda coord: coord.async_set_child_lock(False),
    ),
)


async def async_setup_entry(
    hass: HomeAssistant,
    entry: ConfigEntry,
    async_add_entities: AddEntitiesCallback,
) -> None:
    """Set up Mi Smart Air Purifier switch entities."""
    coordinator: MiAirPurifierDataUpdateCoordinator = hass.data[DOMAIN][entry.entry_id]
    async_add_entities(
        MiAirPurifierSwitch(coordinator, description)
        for description in SWITCH_DESCRIPTIONS
    )


class MiAirPurifierSwitch(MiAirPurifierEntity, SwitchEntity):
    """Representation of a Mi Smart Air Purifier switch."""

    entity_description: MiAirPurifierSwitchEntityDescription

    def __init__(
        self,
        coordinator: MiAirPurifierDataUpdateCoordinator,
        description: MiAirPurifierSwitchEntityDescription,
    ) -> None:
        """Initialize switch entity."""
        super().__init__(coordinator, entity_key=description.key, name=description.name)
        self.entity_description = description

    @property
    def is_on(self) -> bool | None:
        """Return true if switch is on."""
        return bool(
            self.coordinator.get_property(
                self.entity_description.siid,
                self.entity_description.piid,
                False,
            )
        )

    async def async_turn_on(self, **kwargs: Any) -> None:
        """Turn on switch."""
        await self.entity_description.turn_on_fn(self.coordinator)

    async def async_turn_off(self, **kwargs: Any) -> None:
        """Turn off switch."""
        await self.entity_description.turn_off_fn(self.coordinator)
