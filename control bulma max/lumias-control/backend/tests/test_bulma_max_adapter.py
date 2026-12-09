from app.adapters.lumias_bulma_max import MODEL, PROPERTY_MAP


def test_bulma_max_uses_published_miot_service():
    assert MODEL == "nwt.airp.lusair"
    assert PROPERTY_MAP == {
        "power": (2, 1),
        "fault": (2, 2),
        "mode": (2, 3),
        "fan_level": (2, 4),
    }
