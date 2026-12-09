from app.tuya_uart.protocol import (
    CMD_DP_CONTROL,
    CMD_DP_STATUS,
    DP_BOOL,
    DP_ENUM,
    DP_VALUE,
    decode_dp_records,
    encode_control_frame,
    encode_dp_record,
    encode_frame,
    normalize_state,
    parse_frame,
    parse_frames_from_buffer,
)


def test_frame_checksum_and_shape_match_tuya_protocol():
    packet = encode_control_frame([encode_dp_record(3, DP_ENUM, 0)])
    assert packet == bytes.fromhex("55aa00060005030400010012")
    frame = parse_frame(packet)
    assert frame.version == 0
    assert frame.command == CMD_DP_CONTROL
    assert decode_dp_records(frame.data)[0].value == 0


def test_multiple_dp_records_decode_to_normalized_bulma_state():
    payload = b"".join([
        encode_dp_record(1, DP_BOOL, True),
        encode_dp_record(2, DP_VALUE, 30),
        encode_dp_record(3, DP_ENUM, 1),
        encode_dp_record(4, DP_ENUM, 2),
    ])
    state = normalize_state(decode_dp_records(payload))
    assert state == {"power": True, "pm25": 30, "mode": "sleep", "fan_level": "high"}


def test_stream_parser_keeps_partial_frame_and_ignores_noise():
    packet = encode_frame(3, CMD_DP_STATUS, encode_dp_record(2, DP_VALUE, 999))
    buffer = bytearray(b"noise" + packet[:4])
    assert parse_frames_from_buffer(buffer) == []
    buffer.extend(packet[4:])
    frames = parse_frames_from_buffer(buffer)
    assert len(frames) == 1
    assert frames[0].command == CMD_DP_STATUS
    assert decode_dp_records(frames[0].data)[0].value == 999
