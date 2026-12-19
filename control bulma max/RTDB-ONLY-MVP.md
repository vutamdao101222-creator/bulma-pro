# Lumias RTDB-only MVP

Giai doan nay dung Firebase Realtime Database lam nguon du lieu va kenh giao tiep duy nhat cho app va ESP32. Khong dung SQL, MQTT, EMQX hoac bridge.

## Luong du lieu

- App ghi lenh tai `devices/{deviceId}/commands/{commandId}`.
- ESP32 nghe Firebase Realtime Stream tai nhanh lenh cua chinh thiet bi.
- ESP32 cap nhat `devices/{deviceId}/reported` va `devices/{deviceId}/connection`.
- App chi doc danh sach tu `users/{uid}/devices` va doc cac nhanh cua tung device.
- `pairingSessions` luu tien trinh ghep noi tam thoi.

## Rules

`firebase/database.rules.rtdb-only-mvp.json` la bo Rules cho giai doan MVP. Bo Rules cho phep user da dang nhap claim/gỡ lien ket truc tiep qua RTDB khi device da ton tai.

Day chua phai co che claim thuong mai: xac minh chu ky challenge, cap Custom Token va thu hoi credential van can backend ve sau.

## Gioi han hien tai

- BLE/SoftAP van la kenh cuc bo de cap Wi-Fi, khong the thay bang RTDB.
- ESP32 van can mot Firebase identity hop le de ghi `reported` va `connection`.
- Khong dung Device ID don le lam bang chung so huu trong san pham thuong mai.
- Chua deploy Rules len Firebase production.
