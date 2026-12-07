"""Backend configuration loaded from environment variables."""

from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Runtime settings.

    Device credentials are intentionally plain environment values here so the
    adapter can be used from a local Windows service. They are never included
    in API responses or logs.
    """

    device_ip: str | None = None
    device_id: str | None = None
    device_token: str | None = None
    command_timeout: float = 3.0
    discovery_timeout: float = 2.0
    poll_interval: float = 5.0

    model_config = SettingsConfigDict(
        env_file=".env",
        env_prefix="LUMIAS_",
        extra="ignore",
    )


@lru_cache
def get_settings() -> Settings:
    return Settings()
