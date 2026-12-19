
const MQTT_HOST = "z18f71bf.ala.asia-southeast1.emqxsl.com";
const MQTT_PORT = 8084;
const MQTT_PATH = "/mqtt";

// Điền thông tin tài khoản lumias_web của bạn
const MQTT_USERNAME = "lumias_web";
const MQTT_PASSWORD = "Nguyenhuy26@";

const TOPIC_CMD = "lumias/bulma01/cmd";
const TOPIC_STATUS = "lumias/bulma01/status";
const TOPIC_ACK = "lumias/bulma01/ack";
const TOPIC_ONLINE = "lumias/bulma01/online";

let client = null;
let latestStatus = null;
let deviceOnline = false;

const airQualityNames = [
    "Great",
    "Good",
    "Poor",
    "Polluted"
];

const modeNames = [
    "Auto",
    "Sleep",
    "Fan"
];

const fanNames = {
    1: "Low",
    2: "Medium",
    3: "High"
};

function setMessage(message) {
    document.getElementById("message").textContent = message;
}

function setConnection(online) {
    const element = document.getElementById("connection");

    element.className = online
        ? "connection online"
        : "connection offline";

    document.getElementById("connectionText").textContent =
        online ? "MQTT Connected" : "MQTT Disconnected";
}

function connectMQTT() {
    setMessage("Đang kết nối EMQX Cloud...");

    const clientId = "lumias_web_" +
        Math.random().toString(16).slice(2, 10);

    const url = `wss://${MQTT_HOST}:${MQTT_PORT}${MQTT_PATH}`;

    client = mqtt.connect(url, {
        clientId: clientId,
        username: MQTT_USERNAME,
        password: MQTT_PASSWORD,
        clean: true,
        connectTimeout: 10000,
        reconnectPeriod: 5000,
        keepalive: 60
    });

    client.on("connect", function () {
        console.log("MQTT connected");

        setConnection(true);
        setMessage("Đã kết nối EMQX Cloud");

        client.subscribe(
            [TOPIC_STATUS, TOPIC_ACK, TOPIC_ONLINE],
            function (error) {
                if (error) {
                    setMessage("Lỗi đăng ký topic: " + error.message);
                } else {
                    setMessage("Đã đăng ký nhận dữ liệu thiết bị");
                }
            }
        );
    });

    client.on("message", function (topic, payload) {
        const message = payload.toString();

        console.log("MQTT:", topic, message);

        try {
            const data = JSON.parse(message);

            if (topic === TOPIC_STATUS) {
                updateDeviceStatus(data);
            }

            if (topic === TOPIC_ACK) {
                handleAck(data);
            }

            if (topic === TOPIC_ONLINE) {
                deviceOnline = data.online === true;
                updateOnlineDisplay();
            }

        } catch (error) {
            console.error("JSON parse error:", error);
            setMessage("Dữ liệu MQTT không đúng định dạng JSON");
        }
    });

    client.on("reconnect", function () {
        setConnection(false);
        setMessage("Đang kết nối lại EMQX...");
    });

    client.on("offline", function () {
        setConnection(false);
        setMessage("Web đã mất kết nối MQTT");
    });

    client.on("error", function (error) {
        console.error("MQTT error:", error);
        setMessage("Lỗi MQTT: " + error.message);
    });
}

function updateOnlineDisplay() {
    const element = document.getElementById("deviceOnline");

    element.textContent = deviceOnline
        ? "ESP32 Online"
        : "ESP32 Offline";
}

function updateDeviceStatus(data) {
    latestStatus = data;
    deviceOnline = data.online === true;

    updateOnlineDisplay();

    document.getElementById("powerState").textContent =
        data.power === 1 ? "ON" : "OFF";

    document.getElementById("powerButtonText").textContent =
        data.power === 1 ? "TẮT MÁY" : "BẬT MÁY";

    document.getElementById("pmValue").textContent =
        data.pm1_0 ?? "--";

    document.getElementById("airQuality").textContent =
        airQualityNames[data.air_quality] ?? "Unknown";

    document.getElementById("fault").textContent =
        data.fault === 0 ? "Không lỗi" : "Lỗi " + data.fault;

    document.getElementById("filterLife").textContent =
        data.filter_life ?? "--";

    document.getElementById("modeState").textContent =
        modeNames[data.mode] ?? "Unknown";

    document.getElementById("fanState").textContent =
        fanNames[data.fan_level] ?? "Unknown";

    document.getElementById("lightState").textContent =
        data.light === 1 ? "Đang bật" : "Đang tắt";

    document.getElementById("lockState").textContent =
        data.lock === 1 ? "Đang khóa" : "Đang mở khóa";

    document.getElementById("lastUpdate").textContent =
        "Cập nhật: " + new Date().toLocaleString("vi-VN");

    setMessage("Đã nhận trạng thái mới từ máy lọc");
}

function handleAck(data) {
    console.log("ACK:", data);

    if (data.result === "accepted") {
        setMessage("MCU đã nhận lệnh. Đang đọc trạng thái...");
    } else if (data.result === "success") {
        setMessage("Đã cập nhật trạng thái thiết bị");
    } else {
        setMessage(
            "Kết quả: " + data.result +
            " - " + (data.message || "")
        );
    }
}

// ==================================================
// SEND MQTT COMMAND
// ==================================================

function sendCommand(command, value) {
    if (!client || !client.connected) {
        setMessage("Web chưa kết nối EMQX");
        return;
    }

    if (!deviceOnline) {
        setMessage("ESP32 chưa online. Không gửi lệnh.");
        return;
    }

    const data = {
        command: command
    };

    if (command === "power" || command === "light" ||
        command === "lock") {

        let currentValue = 0;

        if (latestStatus) {
            if (command === "power") currentValue = latestStatus.power;
            if (command === "light") currentValue = latestStatus.light;
            if (command === "lock") currentValue = latestStatus.lock;
        }

        data.value = currentValue !== 1;
    }

    if (command === "mode" || command === "fan") {
        data.value = value;
    }

    client.publish(
        TOPIC_CMD,
        JSON.stringify(data),
        { qos: 0, retain: false },
        function (error) {
            if (error) {
                setMessage("Không gửi được lệnh MQTT");
            } else {
                setMessage("Đã gửi lệnh: " + command);
                console.log("Command:", data);
            }
        }
    );
}

function requestStatus() {
    if (!client || !client.connected) {
        setMessage("Web chưa kết nối EMQX");
        return;
    }

    if (!deviceOnline) {
        setMessage("ESP32 đang offline");
        return;
    }

    client.publish(
        TOPIC_CMD,
        JSON.stringify({ command: "status" }),
        { qos: 0, retain: false }
    );

    setMessage("Đã yêu cầu cập nhật trạng thái");
}

// ==================================================
// START
// ==================================================

window.addEventListener("load", function () {
    connectMQTT();
});
