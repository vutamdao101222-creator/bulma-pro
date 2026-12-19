
#ifndef UART_PROTOCOL_H
#define UART_PROTOCOL_H

#include <Arduino.h>

// ==========================================
// LUMIAS BULMA MAX UART PROTOCOL
// ==========================================

#define UART_HEADER_1       0xA5
#define UART_HEADER_2       0xA5

#define UART_VERSION        0x03

#define UART_CMD_CONTROL    0x01
#define UART_CMD_STATUS     0x24

#define UART_MAX_PAYLOAD    64
#define UART_MAX_FRAME      (UART_MAX_PAYLOAD + 7)

// Attribute IDs
#define ATTR_POWER          0x00
#define ATTR_FAULT          0x01
#define ATTR_MODE           0x02
#define ATTR_FAN_LEVEL      0x03
#define ATTR_AIR_QUALITY    0x04
#define ATTR_PM1_0          0x05
#define ATTR_LIGHT          0x06
#define ATTR_LOCK           0x07
#define ATTR_VOC            0x08
#define ATTR_FILTER_LIFE    0x09

// ==========================================
// UART FRAME
// ==========================================

struct UartFrame {
    uint8_t version;
    uint8_t command;
    uint16_t length;
    uint8_t payload[UART_MAX_PAYLOAD];
    uint8_t checksum;
};

// ==========================================
// DEVICE STATUS
// ==========================================

struct LumiasStatus {
    uint8_t power;
    uint8_t fault;
    uint8_t mode;
    uint8_t fanLevel;
    uint8_t airQuality;
    uint16_t pm1_0;
    uint8_t light;
    uint8_t lock;
    uint8_t voc;
    uint8_t filterLife;

    bool valid;
};

// ==========================================
// UART PROTOCOL CLASS
// ==========================================

class UartProtocol {

public:

    UartProtocol();

    void begin(HardwareSerial &serialPort,
               uint32_t baudRate,
               int rxPin,
               int txPin);

    // Receive and parse UART data
    void process();

    // Send control attribute
    bool sendControl(uint8_t dataType,
                     uint8_t attributeId,
                     uint8_t value);

    // Send status query
    bool requestStatus();

    // Read received ACK
    bool takeAck();

    // Read latest device status
    bool getStatus(LumiasStatus &status);

    // Check received data
    bool hasNewFrame();

private:

    HardwareSerial *_serial;

    uint8_t rxBuffer[UART_MAX_FRAME];
    uint16_t rxIndex;

    bool ackReceived;
    bool statusUpdated;

    LumiasStatus deviceStatus;

    void resetParser();

    void parseByte(uint8_t data);

    bool parseFrame();

    bool parseStatus(const uint8_t *payload,
                     uint16_t length);

    uint8_t calculateChecksum(const uint8_t *data,
                              uint16_t length);

    bool sendFrame(uint8_t command,
                   const uint8_t *payload,
                   uint16_t length);
};

#endif
