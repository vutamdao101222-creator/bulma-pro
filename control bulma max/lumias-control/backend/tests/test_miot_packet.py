from app.lan.miot_packet import decode_response, encode_command, parse_hello


def test_packet_round_trip():
    token = "11223344556677d9a03d43936fc38420"
    payload = {"id": 1, "method": "get_properties", "params": [{"siid": 2, "piid": 1}]}
    packet = encode_command(
        device_id="111111",
        token=token,
        message_id=1,
        payload=payload,
    )
    assert decode_response(packet=packet, token=token) == payload


def test_packet_rejects_wrong_token():
    token = "11223344556677d9a03d43936fc38420"
    packet = encode_command(
        device_id="111111",
        token=token,
        message_id=1,
        payload={"id": 1, "method": "miIO.info", "params": []},
    )
    try:
        decode_response(packet=packet, token="00112233445566778899aabbccddeeff")
    except ValueError as exc:
        assert "checksum" in str(exc)
    else:
        raise AssertionError("wrong token was accepted")


def test_hello_hides_zero_token():
    packet = bytes.fromhex(
        "21310020" + "00000000" + "0001e240" + "0000002a" + "00" * 16
    )
    device = parse_hello(packet, "192.168.1.10")
    assert device is not None
    assert device.device_id == "123456"
    assert device.token_available is False
    assert device.token is None


def test_hello_returns_candidate_token_without_printing_it():
    token = "11223344556677d9a03d43936fc38420"
    packet = bytes.fromhex(
        "21310020" + "00000000" + "0001e240" + "0000002a" + token
    )
    device = parse_hello(packet, "192.168.1.10")
    assert device is not None
    assert device.token_available is True
    assert device.token == token
