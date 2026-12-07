"""Base entity class for Mi Smart Air Purifier Local integration."""
from __future__ import annotations

from homeassistant.helpers.device_registry import DeviceInfo
from homeassistant.helpers.update_coordinator import CoordinatorEntity

from .const import DEFAULT_NAME, DOMAIN
from .coordinator import MiAirPurifierDataUpdateCoordinator


class MiAirPurifierEntity(CoordinatorEntity[MiAirPurifierDataUpdateCoordinator]):
    """Base class for Mi Smart Air Purifier entities."""

    _attr_has_entity_name = True

    def __init__(
        self,
        coordinator: MiAirPurifierDataUpdateCoordinator,
        entity_key: str,
        name: str | None = None,
    ) -> None:
        """Initialize the base entity."""
        super().__init__(coordinator)
        self.entity_key = entity_key
        device_id = coordinator.device.did_str or coordinator.device.host
        self._attr_unique_id = f"{device_id}_{entity_key}"
        if name:
            self._attr_name = name

    @property
    def device_info(self) -> DeviceInfo:
        """Return unified device information for Device Registry."""
        device_id = self.coordinator.device.did_str or self.coordinator.device.host
        return DeviceInfo(
            identifiers={(DOMAIN, device_id)},
            name=self.coordinator.config_entry.title if self.coordinator.config_entry else DEFAULT_NAME,
            manufacturer="Smartmi / Xiaomi",
            model="zhimi.airp.mb5",
            sw_version="2.2.7",
            configuration_url=f"http://{self.coordinator.device.host}",
        )

    @property
    def available(self) -> bool:
        """Return if entity is available."""
        return self.coordinator.last_update_success
