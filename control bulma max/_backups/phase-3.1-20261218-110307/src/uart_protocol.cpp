
#include "uart_protocol.h"

// ==========================================
// CONSTRUCTOR
// ==========================================

UartProtocol::UartProtocol() {

    _serial = nullptr;

    rxIndex = 0;

    ackReceived = false;
    statusUpdated = false;

    memset(&deviceStatus, 0, sizeof(deviceStatus));
    deviceStatus.valid = false;
}

// ==========================================
// BEGIN UART
// ==========================================

void UartProtocol::begin(HardwareSerial &serialPort,
                         uint32_t baudRate,
                         int rxPin,
                         int txPin) {

    _serial = &serialPort;

    _serial->begin(
        baudRate,
        SERIAL_8N1,
        rxPin,
        txPin
    );

    resetParser();
}

// ==========================================
// CHECKSUM
// Sum of all preceding frame bytes modulo 256
// ==========================================

uint8_t UartProtocol::calculateChecksum(
    const uint8_t *data,
    uint16_t length) {

    uint16_t sum = 0;

    for (uint16_t i = 0; i < length; i++) {
        sum += data[i];
    }

    return (uint8_t)(sum & 0xFF);
}

// ==========================================
// RESET PARSER
// ==========================================

void UartProtocol::resetParser() {
    rxIndex = 0;
}

// ==========================================
// SEND FRAME
// ==========================================

bool UartProtocol::sendFrame(
    uint8_t command,
    const uint8_t *payload,
    uint16_t length) {

    if (_serial == nullptr ||
        length > UART_MAX_PAYLOAD) {
        return false;
    }

    uint8_t frame[UART_MAX_FRAME];

    frame[0] = UART_HEADER_1;
    frame[1] = UART_HEADER_2;
    frame[2] = UART_VERSION;
    frame[3] = command;
    frame[4] = (length >> 8) & 0xFF;
    frame[5] = length & 0xFF;

    if (length > 0 && payload != nullptr) {
        memcpy(&frame[6], payload, length);
    }

    frame[6 + length] =
        calculateChecksum(frame, 6 + length);

    _serial->write(frame, 7 + length);
    _serial->flush();

    return true;
}

// ==========================================
// SEND CONTROL ATTRIBUTE
// ==========================================

bool UartProtocol::sendControl(
    uint8_t dataType,
    uint8_t attributeId,
    uint8_t value) {

    uint8_t payload[4];

    payload[0] = 0x06;
    payload[1] = dataType;
    payload[2] = attributeId;
    payload[3] = value;

    ackReceived = false;

    return sendFrame(
        UART_CMD_CONTROL,
        payload,
        sizeof(payload)
    );
}

// ==========================================
// REQUEST STATUS
// ==========================================

bool UartProtocol::requestStatus() {

    return sendFrame(
        UART_CMD_STATUS,
        nullptr,
        0
    );
}

// ==========================================
// PARSE STATUS
// ==========================================

bool UartProtocol::parseStatus(
    const uint8_t *payload,
    uint16_t length) {

    uint16_t i = 0;

    LumiasStatus temp = {};

    while (i < length) {

        if (i + 2 > length) {
            return false;
        }

        uint8_t dataType = payload[i];
        uint8_t attributeId = payload[i + 1];

        i += 2;

        uint8_t value = 0;
        uint16_t value16 = 0;

        switch (attributeId) {

            case ATTR_PM1_0:

                if (dataType != 0x04 || i + 2 > length) {
                    return false;
                }

                value16 =
                    ((uint16_t)payload[i] << 8) |
                    payload[i + 1];

                temp.pm1_0 = value16;
                i += 2;
                break;

            default:

                if (i >= length) {
                    return false;
                }

                value = payload[i++];

                switch (attributeId) {

                    case ATTR_POWER:
                        temp.power = value;
                        break;

                    case ATTR_FAULT:
                        temp.fault = value;
                        break;

                    case ATTR_MODE:
                        temp.mode = value;
                        break;

                    case ATTR_FAN_LEVEL:
                        temp.fanLevel = value;
                        break;

                    case ATTR_AIR_QUALITY:
                        temp.airQuality = value;
                        break;

                    case ATTR_LIGHT:
                        temp.light = value;
                        break;

                    case ATTR_LOCK:
                        temp.lock = value;
                        break;

                    case ATTR_VOC:
                        temp.voc = value;
                        break;

                    case ATTR_FILTER_LIFE:
                        temp.filterLife = value;
                        break;

                    default:
                        // Ignore unknown attributes
                        break;
                }

                break;
        }
    }

    temp.valid = true;

    deviceStatus = temp;
    statusUpdated = true;

    return true;
}

// ==========================================
// PARSE FRAME
// ==========================================

bool UartProtocol::parseFrame() {

    if (rxIndex < 7) {
        return false;
    }

    uint16_t length =
        ((uint16_t)rxBuffer[4] << 8) |
        rxBuffer[5];

    if (length > UART_MAX_PAYLOAD) {
        return false;
    }

    if (rxIndex != length + 7) {
        return false;
    }

    uint8_t checksum =
        calculateChecksum(rxBuffer, rxIndex - 1);

    if (checksum != rxBuffer[rxIndex - 1]) {
        return false;
    }

    uint8_t command = rxBuffer[3];

    // ACK frame
    if (command == UART_CMD_CONTROL &&
        length == 1 &&
        rxBuffer[6] == 0x06) {

        ackReceived = true;
        return true;
    }

    // Status response
    if (command == UART_CMD_STATUS) {

        return parseStatus(
            &rxBuffer[6],
            length
        );
    }

    return true;
}

// ==========================================
// RECEIVE BYTE
// ==========================================

void UartProtocol::parseByte(uint8_t data) {

    if (rxIndex >= UART_MAX_FRAME) {
        resetParser();
    }

    if (rxIndex == 0) {

        if (data != UART_HEADER_1) {
            return;
        }

        rxBuffer[rxIndex++] = data;
        return;
    }

    if (rxIndex == 1) {

        if (data != UART_HEADER_2) {
            resetParser();
            return;
        }

        rxBuffer[rxIndex++] = data;
        return;
    }

    rxBuffer[rxIndex++] = data;

    if (rxIndex == 6) {

        uint16_t length =
            ((uint16_t)rxBuffer[4] << 8) |
            rxBuffer[5];

        if (length > UART_MAX_PAYLOAD) {
            resetParser();
            return;
        }
    }

    if (rxIndex >= 6) {

        uint16_t expectedLength =
            (((uint16_t)rxBuffer[4] << 8) |
             rxBuffer[5]) + 7;

        if (rxIndex == expectedLength) {

            parseFrame();
            resetParser();
        }
    }
}

// ==========================================
// PROCESS UART
// ==========================================

void UartProtocol::process() {

    if (_serial == nullptr) {
        return;
    }

    while (_serial->available()) {

        uint8_t data = _serial->read();

        parseByte(data);
    }
}

// ==========================================
// TAKE ACK
// ==========================================

bool UartProtocol::takeAck() {

    if (!ackReceived) {
        return false;
    }

    ackReceived = false;

    return true;
}

// ==========================================
// GET STATUS
// ==========================================

bool UartProtocol::getStatus(LumiasStatus &status) {

    if (!statusUpdated) {
        return false;
    }

    status = deviceStatus;

    statusUpdated = false;

    return true;
}

// ==========================================
// CHECK NEW FRAME
// ==========================================

bool UartProtocol::hasNewFrame() {
    return statusUpdated || ackReceived;
}
