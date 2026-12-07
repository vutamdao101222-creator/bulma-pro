"""Sensor platform for Mi Smart Air Purifier Local integration."""
from __future__ import annotations

from dataclasses import dataclass
from typing import Any, Callable

from homeassistant.components.sensor import (
    SensorDeviceClass,
    SensorEntity,
    SensorEntityDescription,
    SensorStateClass,
)
from homeassistant.config_entries import ConfigEntry
try:
    from homeassistant.const import UnitOfDensity
    UNIT_PM25 = UnitOfDensity.MICROGRAMS_PER_CUBIC_METER
except ImportError:
    from homeassistant.const import CONCENTRATION_MICROGRAMS_PER_CUBIC_METER
    UNIT_PM25 = CONCENTRATION_MICROGRAMS_PER_CUBIC_METER

from homeassistant.const import (
    PERCENTAGE,
    EntityCategory,
    UnitOfTemperature,
    UnitOfTime,
)
from homeassistant.core import HomeAssistant
from homeassistant.helpers.entity_platform import AddEntitiesCallback

from .const import (
    DOMAIN,
    FAULT_MAP,
    PIID_FAULT,
    PIID_FILTER_LEFT_TIME,
    PIID_FILTER_LIFE,
    PIID_FILTER_USED_TIME,
    PIID_HUMIDITY,
    PIID_MOTOR_RPM,
    PIID_PM25,
    PIID_TEMPERATURE,
    SIID_AIR_PURIFIER,
    SIID_CUSTOM,
    SIID_ENVIRONMENT,
    SIID_FILTER,
)
from .coordinator import MiAirPurifierDataUpdateCoordinator
from .entity import MiAirPurifierEntity


@dataclass(frozen=True, kw_only=True)
class MiAirPurifierSensorEntityDescription(SensorEntityDescription):
    """Class describing Mi Smart Air Purifier sensor entities."""

    siid: int
    piid: int
    value_fn: Callable[[Any], Any] = lambda val: val


SENSOR_DESCRIPTIONS: tuple[MiAirPurifierSensorEntityDescription, ...] = (
    MiAirPurifierSensorEntityDescription(
        key="pm25",
        name="PM2.5",
        device_class=SensorDeviceClass.PM25,
        state_class=SensorStateClass.MEASUREMENT,
        native_unit_of_measurement=UNIT_PM25,
        suggested_display_precision=0,
        siid=SIID_ENVIRONMENT,
        piid=PIID_PM25,
        value_fn=lambda val: round(float(val), 1) if val is not None else None,
    ),
    MiAirPurifierSensorEntityDescription(
        key="humidity",
        name="Humidity",
        device_class=SensorDeviceClass.HUMIDITY,
        state_class=SensorStateClass.MEASUREMENT,
        native_unit_of_measurement=PERCENTAGE,
        siid=SIID_ENVIRONMENT,
        piid=PIID_HUMIDITY,
    ),
    MiAirPurifierSensorEntityDescription(
        key="temperature",
        name="Temperature",
        device_class=SensorDeviceClass.TEMPERATURE,
        state_class=SensorStateClass.MEASUREMENT,
        native_unit_of_measurement=UnitOfTemperature.CELSIUS,
        suggested_display_precision=1,
        siid=SIID_ENVIRONMENT,
        piid=PIID_TEMPERATURE,
        value_fn=lambda val: round(float(val), 1) if val is not None else None,
    ),
    MiAirPurifierSensorEntityDescription(
        key="filter_life",
        name="Filter Life",
        icon="mdi:percent",
        state_class=SensorStateClass.MEASUREMENT,
        native_unit_of_measurement=PERCENTAGE,
        entity_category=EntityCategory.DIAGNOSTIC,
        siid=SIID_FILTER,
        piid=PIID_FILTER_LIFE,
    ),
    MiAirPurifierSensorEntityDescription(
        key="filter_left_time",
        name="Filter Days Remaining",
        icon="mdi:clock-outline",
        native_unit_of_measurement=UnitOfTime.DAYS,
        entity_category=EntityCategory.DIAGNOSTIC,
        siid=SIID_FILTER,
        piid=PIID_FILTER_LEFT_TIME,
    ),
    MiAirPurifierSensorEntityDescription(
        key="filter_used_time",
        name="Filter Used Time",
        icon="mdi:clock-outline",
        native_unit_of_measurement=UnitOfTime.HOURS,
        entity_category=EntityCategory.DIAGNOSTIC,
        siid=SIID_FILTER,
        piid=PIID_FILTER_USED_TIME,
    ),
    MiAirPurifierSensorEntityDescription(
        key="motor_speed",
        name="Motor Speed",
        icon="mdi:fan",
        state_class=SensorStateClass.MEASUREMENT,
        native_unit_of_measurement="rpm",
        entity_category=EntityCategory.DIAGNOSTIC,
        siid=SIID_CUSTOM,
        piid=PIID_MOTOR_RPM,
    ),
    MiAirPurifierSensorEntityDescription(
        key="fault",
        name="Fault Status",
        device_class=SensorDeviceClass.ENUM,
        options=list(FAULT_MAP.values()),
        icon="mdi:alert-circle-outline",
        entity_category=EntityCategory.DIAGNOSTIC,
        siid=SIID_AIR_PURIFIER,
        piid=PIID_FAULT,
        value_fn=lambda val: FAULT_MAP.get(val, f"Unknown ({val})"),
    ),
)


async def async_setup_entry(
    hass: HomeAssistant,
    entry: ConfigEntry,
    async_add_entities: AddEntitiesCallback,
) -> None:
    """Set up Mi Smart Air Purifier sensor entities."""
    coordinator: MiAirPurifierDataUpdateCoordinator = hass.data[DOMAIN][entry.entry_id]
    async_add_entities(
        MiAirPurifierSensor(coordinator, description)
        for description in SENSOR_DESCRIPTIONS
    )


class MiAirPurifierSensor(MiAirPurifierEntity, SensorEntity):
    """Representation of a Mi Smart Air Purifier sensor."""

    entity_description: MiAirPurifierSensorEntityDescription

    def __init__(
        self,
        coordinator: MiAirPurifierDataUpdateCoordinator,
        description: MiAirPurifierSensorEntityDescription,
    ) -> None:
        """Initialize the sensor entity."""
        super().__init__(coordinator, entity_key=description.key, name=description.name)
        self.entity_description = description

    @property
    def native_value(self) -> Any:
        """Return native value of the sensor."""
        raw_val = self.coordinator.get_property(
            self.entity_description.siid,
            self.entity_description.piid,
        )
        if raw_val is None:
            return None
        return self.entity_description.value_fn(raw_val)
