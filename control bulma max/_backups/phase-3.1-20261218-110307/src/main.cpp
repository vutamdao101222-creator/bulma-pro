#include <Arduino.h>
#include "esp_heap_caps.h"
#include "product_config.h"
#include "device_storage.h"
#include "device_identity.h"
#include "wifi_manager.h"
#include "connection_manager.h"
#include "firebase_transport.h"
#include "uart_protocol.h"

HardwareSerial DeviceSerial(2);
UartProtocol uart;
DeviceStorage storage;
DeviceIdentity identity;
WifiManager wifi;
ConnectionManager connection;
FirebaseTransport firebase;

static void printRuntimeMetrics() {
    static unsigned long last = 0;
    if (millis() - last < 60000) return;
    last = millis();
    Serial.printf("runtime heap=%lu minHeap=%lu largest=%lu stack=%lu\n",
                  static_cast<unsigned long>(ESP.getFreeHeap()), static_cast<unsigned long>(ESP.getMinFreeHeap()),
                  static_cast<unsigned long>(heap_caps_get_largest_free_block(MALLOC_CAP_8BIT)),
                  static_cast<unsigned long>(uxTaskGetStackHighWaterMark(nullptr)));
}

void setup() {
    Serial.begin(115200);
    delay(200);
    Serial.println("LUMIAS BULMA MAX - Firebase Phase 3");

    if (!storage.begin()) {
        Serial.println("NVS open failed; identity generation stopped");
        return;
    }
    if (!identity.begin(storage)) {
        Serial.println("Identity NVS is corrupt; refusing to generate a replacement identity");
        return;
    }
    Serial.printf("device=%s model=%s credentialVersion=%lu state=%s\n",
                  identity.deviceId().c_str(), LUMIAS_MODEL_NAME, static_cast<unsigned long>(identity.credentialVersion()), identity.provisioningState().c_str());
    Serial.printf("bluetooth=%s softap=%s publicKeyFingerprint=%s\n",
                  identity.bluetoothName().c_str(), identity.softApName().c_str(), identity.publicKeyFingerprint().c_str());

    wifi.begin(storage);
    connection.begin(storage, identity, wifi);
    firebase.begin(storage, identity, wifi, connection);

    uart.begin(DeviceSerial, UART_BAUD_RATE, UART2_RX_PIN, UART2_TX_PIN);
    Serial.println("UART2 initialized; Firebase commands are validate/queue only in Phase 3");
}

void loop() {
    // UART processing stays on the main loop and never calls Firebase/TLS.
    uart.process();

    FirebaseCommand command;
    while (firebase.popCommand(command)) {
        // Deliberately do not call sendControl() or requestStatus() in Phase 3.
        // The shared executor is introduced in Phase 4 after this queue is validated on hardware.
        Serial.printf("queued command id=%s type=%s expires=%lld\n", command.commandId.c_str(), command.type.c_str(), command.expiresAt);
    }
    printRuntimeMetrics();
    delay(1);
}
