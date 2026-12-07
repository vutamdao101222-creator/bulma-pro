"""Config flow for Mi Smart Air Purifier Local integration."""
from __future__ import annotations

import logging
from typing import Any

import voluptuous as vol

from homeassistant import config_entries
from homeassistant.const import CONF_HOST, CONF_NAME, CONF_PORT, CONF_SCAN_INTERVAL, CONF_TOKEN
from homeassistant.core import callback
from homeassistant.data_entry_flow import FlowResult
from homeassistant.helpers import config_validation as cv

from .const import (
    CONF_DID,
    CONF_MODEL,
    DEFAULT_NAME,
    DEFAULT_PORT,
    DEFAULT_SCAN_INTERVAL,
    DOMAIN,
    PIID_POWER,
    SIID_AIR_PURIFIER,
)
from .device import MiOTLocalDevice, async_discover_devices

_LOGGER = logging.getLogger(__name__)

class MiAirPurifierConfigFlow(config_entries.ConfigFlow, domain=DOMAIN):
    """Handle a config flow for Mi Smart Air Purifier Local."""

    VERSION = 1

    def __init__(self) -> None:
        """Initialize config flow."""
        self._discovered_devices: list[dict[str, Any]] = []
        self._selected_device: dict[str, Any] | None = None

    async def async_step_user(self, user_input: dict[str, Any] | None = None) -> FlowResult:
        """Handle the initial step - run discovery or manual entry."""
        if user_input is not None:
            selected_choice = user_input.get("device")
            if selected_choice == "manual":
                return await self.async_step_manual()
            
            # Find the chosen device
            for dev in self._discovered_devices:
                if dev["ip"] == selected_choice:
                    self._selected_device = dev
                    return await self.async_step_manual()
            return await self.async_step_manual()

        # Discover devices on LAN
        try:
            self._discovered_devices = await async_discover_devices(timeout=1.5)
        except Exception as ex:
            _LOGGER.debug("Discovery error: %s", ex)
            self._discovered_devices = []

        if self._discovered_devices:
            device_choices = {
                dev["ip"]: f"Mi Air Purifier ({dev['ip']} - DID: {dev['did']})"
                for dev in self._discovered_devices
            }
            device_choices["manual"] = "Configure manually by IP address"

            return self.async_show_form(
                step_id="user",
                data_schema=vol.Schema({
                    vol.Required("device", default=self._discovered_devices[0]["ip"]): vol.In(device_choices),
                }),
            )

        return await self.async_step_manual()

    async def async_step_manual(self, user_input: dict[str, Any] | None = None) -> FlowResult:
        """Handle manual IP and token entry."""
        errors: dict[str, str] = {}

        if user_input is not None:
            host = user_input[CONF_HOST].strip()
            token = user_input[CONF_TOKEN].strip()
            name = user_input.get(CONF_NAME, DEFAULT_NAME).strip()
            port = user_input.get(CONF_PORT, DEFAULT_PORT)

            if len(token) != 32:
                errors[CONF_TOKEN] = "invalid_token_length"
            else:
                try:
                    bytes.fromhex(token)
                except ValueError:
                    errors[CONF_TOKEN] = "invalid_token_hex"

            if not errors:
                # Test connection to device
                try:
                    device = MiOTLocalDevice(host=host, token_hex=token, port=port)
                    handshake_ok = await device.async_handshake()
                    if not handshake_ok:
                        errors["base"] = "cannot_connect"
                    else:
                        # Test querying power property
                        props = await device.async_get_properties([{"siid": SIID_AIR_PURIFIER, "piid": PIID_POWER}])
                        if not props and (SIID_AIR_PURIFIER, PIID_POWER) not in props:
                            _LOGGER.warning("Handshake succeeded but property query returned empty from %s", host)

                        did = device.did_str or host
                        unique_id = f"mi_airpurifier_{did}"
                        await self.async_set_unique_id(unique_id)
                        self._abort_if_unique_id_configured()

                        return self.async_create_entry(
                            title=name,
                            data={
                                CONF_HOST: host,
                                CONF_PORT: port,
                                CONF_TOKEN: token,
                                CONF_DID: did,
                                CONF_MODEL: "zhimi.airp.mb5",
                            },
                        )
                except config_entries.AbortFlow:
                    raise
                except Exception as err:
                    _LOGGER.error("Connection error to %s: %s", host, err)
                    errors["base"] = "cannot_connect"

        default_host = self._selected_device.get("ip", "") if self._selected_device else ""
        default_name = f"{DEFAULT_NAME} ({default_host})" if default_host else DEFAULT_NAME

        schema_dict: dict[Any, Any] = {}
        if default_host:
            schema_dict[vol.Required(CONF_HOST, default=default_host)] = str
        else:
            schema_dict[vol.Required(CONF_HOST)] = str

        schema_dict[vol.Required(CONF_TOKEN)] = str
        schema_dict[vol.Optional(CONF_NAME, default=default_name)] = str
        schema_dict[vol.Optional(CONF_PORT, default=DEFAULT_PORT)] = int

        return self.async_show_form(
            step_id="manual",
            data_schema=vol.Schema(schema_dict),
            errors=errors,
        )

    @staticmethod
    @callback
    def async_get_options_flow(config_entry: config_entries.ConfigEntry) -> config_entries.OptionsFlow:
        """Get options flow for this handler."""
        return MiAirPurifierOptionsFlow(config_entry)


class MiAirPurifierOptionsFlow(config_entries.OptionsFlow):
    """Handle options flow for Mi Smart Air Purifier Local."""

    def __init__(self, config_entry: config_entries.ConfigEntry) -> None:
        """Initialize options flow."""
        self.config_entry = config_entry

    async def async_step_init(self, user_input: dict[str, Any] | None = None) -> FlowResult:
        """Manage the options."""
        if user_input is not None:
            return self.async_create_entry(title="", data=user_input)

        current_interval = self.config_entry.options.get(
            CONF_SCAN_INTERVAL,
            DEFAULT_SCAN_INTERVAL,
        )

        return self.async_show_form(
            step_id="init",
            data_schema=vol.Schema({
                vol.Required(
                    CONF_SCAN_INTERVAL,
                    default=current_interval,
                ): vol.All(vol.Coerce(int), vol.Range(min=5, max=60)),
            }),
        )
