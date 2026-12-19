
#include <Arduino.h>
#include <WiFi.h>
#include <WiFiClientSecure.h>
#include <PubSubClient.h>

#include "wifi_config.h"
#include "mqtt_config.h"
#include "emqx_ca.h"
#include "uart_protocol.h"

// ==================================================
// HARDWARE CONFIGURATION
// ==================================================

#define UART2_RX_PIN 16
#define UART2_TX_PIN 17
#define UART_BAUD_RATE 9600

HardwareSerial DeviceSerial(2);
UartProtocol uart;

// ==================================================
// MQTT CLIENT
// ==================================================

WiFiClientSecure secureClient;
PubSubClient mqtt(secureClient);

// ==================================================
// TIMING
// ==================================================

const unsigned long MQTT_RECONNECT_INTERVAL = 5000;
const unsigned long ACK_TIMEOUT = 3000;
const unsigned long STATUS_TIMEOUT = 3000;
const unsigned long STATUS_POLL_INTERVAL = 10000;

unsigned long lastMqttReconnect = 0;
unsigned long lastStatusPoll = 0;
unsigned long commandStartedAt = 0;

// ==================================================
// COMMAND STATE
// ==================================================

enum CommandState {
    CMD_IDLE,
    CMD_WAIT_ACK,
    CMD_WAIT_STATUS
};

CommandState commandState = CMD_IDLE;

struct PendingCommand {
    uint8_t dataType;
    uint8_t attributeId;
    uint8_t value;
    String name;
    bool valid;
};

PendingCommand pendingCommand = {0, 0, 0, "", false};

// ==================================================
// JSON HELPERS
// Simple parser for the documented command format
// ==================================================

String getJsonString(const String &json,
                     const char *key) {

    String searchKey = "\"" + String(key) + "\"";

    int pos = json.indexOf(searchKey);

    if (pos < 0) return "";

    pos = json.indexOf(':', pos);

    if (pos < 0) return "";

    pos++;

    while (pos < (int)json.length() &&
           isspace(json[pos])) {
        pos++;
    }

    if (pos >= (int)json.length() ||
        json[pos] != '"') {
        return "";
    }

    int start = pos + 1;
    int end = json.indexOf('"', start);

    if (end < 0) return "";

    return json.substring(start, end);
}

bool getJsonBool(const String &json,
                 const char *key,
                 bool &value) {

    String searchKey = "\"" + String(key) + "\"";

    int pos = json.indexOf(searchKey);

    if (pos < 0) return false;

    pos = json.indexOf(':', pos);

    if (pos < 0) return false;

    String remaining = json.substring(pos + 1);
    remaining.trim();

    if (remaining.startsWith("true")) {
        value = true;
        return true;
    }

    if (remaining.startsWith("false")) {
        value = false;
        return true;
    }

    return false;
}

// ==================================================
// MQTT PUBLISH HELPERS
// ==================================================

void publishAck(const char *result,
                const char *message) {

    String json = "{";
    json += "\"result\":\"" + String(result) + "\",";
    json += "\"message\":\"" + String(message) + "\"";
    json += "}";

    mqtt.publish(TOPIC_ACK, json.c_str());
}

void publishStatus(const LumiasStatus &s) {

    String json = "{";

    json += "\"online\":true,";
    json += "\"power\":" + String(s.power) + ",";
    json += "\"fault\":" + String(s.fault) + ",";
    json += "\"mode\":" + String(s.mode) + ",";
    json += "\"fan_level\":" + String(s.fanLevel) + ",";
    json += "\"air_quality\":" + String(s.airQuality) + ",";
    json += "\"pm1_0\":" + String(s.pm1_0) + ",";
    json += "\"light\":" + String(s.light) + ",";
    json += "\"lock\":" + String(s.lock) + ",";
    json += "\"voc\":" + String(s.voc) + ",";
    json += "\"filter_life\":" + String(s.filterLife);

    json += "}";

    bool result = mqtt.publish(
        TOPIC_STATUS,
        json.c_str(),
        true
    );

    Serial.println("Published device status: " +
                   String(result ? "SUCCESS" : "FAILED"));

    Serial.println(json);
}

// ==================================================
// WIFI CONNECTION
// ==================================================

void connectWiFi() {

    if (WiFi.status() == WL_CONNECTED) {
        return;
    }

    Serial.print("Connecting WiFi...");

    WiFi.mode(WIFI_STA);
    WiFi.begin(WIFI_SSID, WIFI_PASSWORD);

    while (WiFi.status() != WL_CONNECTED) {
        delay(500);
        Serial.print(".");
    }

    Serial.println();
    Serial.println("WiFi connected!");
    Serial.print("IP: ");
    Serial.println(WiFi.localIP());
}

// ==================================================
// MQTT CALLBACK
// ==================================================

void mqttCallback(char *topic,
                  byte *payload,
                  unsigned int length) {

    String message;

    for (unsigned int i = 0; i < length; i++) {
        message += (char)payload[i];
    }

    Serial.println();
    Serial.println("MQTT MESSAGE RECEIVED");
    Serial.println("Topic: " + String(topic));
    Serial.println("Payload: " + message);

    if (String(topic) != TOPIC_CMD) {
        return;
    }

    if (commandState != CMD_IDLE) {
        publishAck("busy", "Another command is processing");
        return;
    }

    String command = getJsonString(message, "command");

    if (command == "") {
        publishAck("error", "Missing command");
        return;
    }

    // ----------------------------------------------
    // STATUS QUERY
    // ----------------------------------------------

    if (command == "status") {

        if (uart.requestStatus()) {
            commandState = CMD_WAIT_STATUS;
            commandStartedAt = millis();
            Serial.println("UART status query sent");
        } else {
            publishAck("error", "UART status query failed");
        }

        return;
    }

    bool boolValue = false;
    String stringValue;

    uint8_t dataType = 0;
    uint8_t attributeId = 0;
    uint8_t value = 0;

    // ----------------------------------------------
    // POWER
    // ----------------------------------------------

    if (command == "power") {

        if (!getJsonBool(message, "value", boolValue)) {
            publishAck("error", "Invalid power value");
            return;
        }

        dataType = 0x00;
        attributeId = ATTR_POWER;
        value = boolValue ? 1 : 0;
    }

    // ----------------------------------------------
    // MODE
    // ----------------------------------------------

    else if (command == "mode") {

        stringValue = getJsonString(message, "value");

        dataType = 0x02;
        attributeId = ATTR_MODE;

        if (stringValue == "auto") {
            value = 0;
        }
        else if (stringValue == "sleep") {
            value = 1;
        }
        else if (stringValue == "fan") {
            value = 2;
        }
        else {
            publishAck("error", "Invalid mode");
            return;
        }
    }

    // ----------------------------------------------
    // FAN LEVEL
    // ----------------------------------------------

    else if (command == "fan") {

        stringValue = getJsonString(message, "value");

        dataType = 0x02;
        attributeId = ATTR_FAN_LEVEL;

        if (stringValue == "low") {
            value = 1;
        }
        else if (stringValue == "medium") {
            value = 2;
        }
        else if (stringValue == "high") {
            value = 3;
        }
        else {
            publishAck("error", "Invalid fan level");
            return;
        }
    }

    // ----------------------------------------------
    // LIGHT
    // ----------------------------------------------

    else if (command == "light") {

        if (!getJsonBool(message, "value", boolValue)) {
            publishAck("error", "Invalid light value");
            return;
        }

        dataType = 0x00;
        attributeId = ATTR_LIGHT;
        value = boolValue ? 1 : 0;
    }

    // ----------------------------------------------
    // PHYSICAL KEY LOCK
    // ----------------------------------------------

    else if (command == "lock") {

        if (!getJsonBool(message, "value", boolValue)) {
            publishAck("error", "Invalid lock value");
            return;
        }

        dataType = 0x00;
        attributeId = ATTR_LOCK;
        value = boolValue ? 1 : 0;
    }

    else {

        publishAck("error", "Unknown command");
        return;
    }

    // ----------------------------------------------
    // SAVE COMMAND
    // ----------------------------------------------

    pendingCommand.dataType = dataType;
    pendingCommand.attributeId = attributeId;
    pendingCommand.value = value;
    pendingCommand.name = command;
    pendingCommand.valid = true;

    Serial.println("Command accepted: " + command);
}

// ==================================================
// MQTT CONNECTION
// ==================================================

bool connectMQTT() {

    if (mqtt.connected()) {
        return true;
    }

    Serial.print("Connecting EMQX...");

    if (mqtt.connect(
            MQTT_CLIENT_ID,
            MQTT_USERNAME,
            MQTT_PASSWORD)) {

        Serial.println("SUCCESS");

        bool subscribed = mqtt.subscribe(TOPIC_CMD);

        Serial.println(
            subscribed ?
            "Subscribed to command topic" :
            "Subscribe failed"
        );

        mqtt.publish(
            TOPIC_ONLINE,
            "{\"online\":true}",
            true
        );

        return true;
    }

    Serial.print("MQTT failed, state: ");
    Serial.println(mqtt.state());

    return false;
}

// ==================================================
// PROCESS UART ACK AND STATUS
// ==================================================

void processUartResponse() {

    uart.process();

    // ----------------------------------------------
    // WAIT ACK
    // ----------------------------------------------

    if (commandState == CMD_WAIT_ACK) {

        if (uart.takeAck()) {

            Serial.println("MCU ACK RECEIVED");

            publishAck("accepted", "MCU ACK received");

            if (uart.requestStatus()) {

                commandState = CMD_WAIT_STATUS;
                commandStartedAt = millis();

                Serial.println("Status query sent");

            } else {

                publishAck("error", "Status query failed");
                commandState = CMD_IDLE;
            }

            return;
        }

        if (millis() - commandStartedAt > ACK_TIMEOUT) {

            Serial.println("MCU ACK TIMEOUT");

            publishAck("timeout", "MCU did not respond");

            commandState = CMD_IDLE;
            pendingCommand.valid = false;
        }
    }

    // ----------------------------------------------
    // WAIT STATUS
    // ----------------------------------------------

    if (commandState == CMD_WAIT_STATUS) {

        LumiasStatus status;

        if (uart.getStatus(status)) {

            Serial.println("MCU STATUS RECEIVED");

            if (mqtt.connected()) {
                publishStatus(status);
                publishAck("success", "Device status updated");
            }

            commandState = CMD_IDLE;
            pendingCommand.valid = false;

            return;
        }

        if (millis() - commandStartedAt > STATUS_TIMEOUT) {

            Serial.println("STATUS TIMEOUT");

            publishAck("timeout", "Status response timeout");

            commandState = CMD_IDLE;
            pendingCommand.valid = false;
        }
    }
}

// ==================================================
// SEND PENDING UART COMMAND
// ==================================================

void processPendingCommand() {

    if (!pendingCommand.valid ||
        commandState != CMD_IDLE) {
        return;
    }

    Serial.println("Sending UART command...");
    Serial.print("Attribute ID: ");
    Serial.println(pendingCommand.attributeId);

    Serial.print("Value: ");
    Serial.println(pendingCommand.value);

    bool result = uart.sendControl(
        pendingCommand.dataType,
        pendingCommand.attributeId,
        pendingCommand.value
    );

    if (result) {

        commandState = CMD_WAIT_ACK;
        commandStartedAt = millis();

        Serial.println("UART command sent");

    } else {

        publishAck("error", "UART transmission failed");

        pendingCommand.valid = false;
    }
}

// ==================================================
// SETUP
// ==================================================

void setup() {

    Serial.begin(115200);
    delay(1000);

    Serial.println();
    Serial.println("==================================");
    Serial.println("LUMIAS BULMA MAX");
    Serial.println("MQTT + UART CONTROL SYSTEM");
    Serial.println("==================================");

    // UART initialization
    uart.begin(
        DeviceSerial,
        UART_BAUD_RATE,
        UART2_RX_PIN,
        UART2_TX_PIN
    );

    Serial.println("UART2 initialized");

    // WiFi
    connectWiFi();

    // TLS CA
    secureClient.setCACert(EMQX_CA_CERT);

    // MQTT
    mqtt.setServer(MQTT_BROKER, MQTT_PORT);
    mqtt.setCallback(mqttCallback);
    mqtt.setBufferSize(512);
    mqtt.setKeepAlive(60);
    mqtt.setSocketTimeout(5);

    connectMQTT();
}

// ==================================================
// LOOP
// ==================================================

void loop() {

    if (WiFi.status() != WL_CONNECTED) {
        connectWiFi();
    }

    if (!mqtt.connected()) {

        unsigned long now = millis();

        if (now - lastMqttReconnect >=
            MQTT_RECONNECT_INTERVAL) {

            lastMqttReconnect = now;
            connectMQTT();
        }
    }
    else {

        mqtt.loop();
    }

    // UART receive must be processed continuously
    processUartResponse();

    // Send pending command
    if (mqtt.connected()) {
        processPendingCommand();
    }

    // Periodic status query when idle
    if (mqtt.connected() &&
        commandState == CMD_IDLE &&
        !pendingCommand.valid &&
        millis() - lastStatusPoll >= STATUS_POLL_INTERVAL) {

        lastStatusPoll = millis();

        if (uart.requestStatus()) {
            commandState = CMD_WAIT_STATUS;
            commandStartedAt = millis();

            Serial.println("Periodic status query");
        }
    }

    delay(2);
}
