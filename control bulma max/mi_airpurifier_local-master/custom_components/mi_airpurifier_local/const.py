"""Constants for the Mi Smart Air Purifier Local integration."""
from datetime import timedelta
import logging

DOMAIN = "mi_airpurifier_local"
LOGGER = logging.getLogger(__package__)

DEFAULT_NAME = "Mi Smart Air Purifier 4"
DEFAULT_PORT = 54321
DEFAULT_SCAN_INTERVAL = 15  # seconds
CONF_DID = "did"
CONF_MODEL = "model"

# Services and Properties mapping for Mi Smart Air Purifier 4 (zhimi.airp.mb5)
# Service 2: Air Purifier
SIID_AIR_PURIFIER = 2
PIID_POWER = 1  # bool
PIID_FAULT = 2  # int (0: No faults, 1: Particle sensor, 2: Temp sensor, 3: Humidity sensor, 4: No filter)
PIID_MODE = 4  # int (0: Auto, 1: Sleep, 2: Favorite/Manual, 3: Fan/Level)
PIID_FAN_LEVEL = 5  # int (1: Level 1, 2: Level 2, 3: Level 3)
PIID_ANION = 6  # bool

# Service 3: Environment
SIID_ENVIRONMENT = 3
PIID_HUMIDITY = 1  # int (%)
PIID_PM25 = 4  # float (ug/m3)
PIID_TEMPERATURE = 7  # float (deg C)

# Service 4: Filter
SIID_FILTER = 4
PIID_FILTER_LIFE = 1  # int (%)
PIID_FILTER_USED_TIME = 3  # int (hours)
PIID_FILTER_LEFT_TIME = 4  # int (days)
AIID_RESET_FILTER_LIFE = 1  # Action: Reset filter life

# Service 6: Alarm
SIID_ALARM = 6
PIID_BUZZER = 1  # bool

# Service 8: Physical Controls Locked (Child Lock)
SIID_PHYSICAL_LOCK = 8
PIID_CHILD_LOCK = 1  # bool

# Service 13: Screen
SIID_SCREEN = 13
PIID_BRIGHTNESS = 2  # int (0: Off, 1: Dim, 2: Bright)

# Service 9: Custom Service
SIID_CUSTOM = 9
PIID_MOTOR_RPM = 1  # int (rpm)
PIID_FAVORITE_SPEED = 2  # int (200..2300)
PIID_MOTOR_SET_SPEED = 4  # int
PIID_FAVORITE_LEVEL = 5  # int (0..11)
PIID_DOOR_OPEN = 6  # bool
PIID_MANUAL_LEVEL = 9  # int

# Modes
MODE_AUTO = 0
MODE_SLEEP = 1
MODE_FAVORITE = 2
MODE_FAN_LEVEL = 3

PRESET_AUTO = "Auto"
PRESET_SLEEP = "Sleep"
PRESET_FAVORITE = "Favorite"
PRESET_LEVEL_1 = "Level 1"
PRESET_LEVEL_2 = "Level 2"
PRESET_LEVEL_3 = "Level 3"

PRESET_MODES = [
    PRESET_AUTO,
    PRESET_SLEEP,
    PRESET_FAVORITE,
    PRESET_LEVEL_1,
    PRESET_LEVEL_2,
    PRESET_LEVEL_3,
]

BRIGHTNESS_OFF = "Off"
BRIGHTNESS_DIM = "Dim"
BRIGHTNESS_BRIGHT = "Bright"

BRIGHTNESS_MAP = {
    0: BRIGHTNESS_OFF,
    1: BRIGHTNESS_DIM,
    2: BRIGHTNESS_BRIGHT,
}

BRIGHTNESS_REVERSE_MAP = {v: k for k, v in BRIGHTNESS_MAP.items()}

FAULT_MAP = {
    0: "No Faults",
    1: "Particle sensor error",
    2: "Temperature sensor error",
    3: "Humidity sensor error",
    4: "No filter installed",
}
