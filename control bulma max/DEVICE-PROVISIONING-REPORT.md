# Báo cáo provisioning Lumias Bulma Max

## Đã triển khai

- App có luồng BLE tìm và chọn Bulma Max, yêu cầu quyền Bluetooth theo phiên bản Android, kết nối GATT, yêu cầu ESP32 quét Wi-Fi, chọn mạng, nhập/hiện mật khẩu và hiển thị trạng thái thật do firmware gửi.
- Firmware quảng bá cùng GATT service với app, trả danh tính thiết bị, quét Wi-Fi, nhận cấu hình theo từng gói BLE, thử kết nối mạng, xác thực Firebase và chỉ lưu SSID/mật khẩu vào NVS sau khi hoàn tất bước xác minh owner. Khi thử sai Wi-Fi, firmware báo lỗi và app cho chọn lại.
- Danh sách thiết bị có thao tác đặt lại Wi-Fi cho owner; firmware kiểm tra Firebase ID token và role owner. Nút nguồn không gọi provisioning.
- Quy tắc RTDB và test dùng Emulator được đặt trong source local; không deploy Rules, không sửa Firebase production.
- Thêm tương thích build cho mã JNI sinh của `react-native-zeroconf` với React Native 0.89.

## Kiểm tra

| Phần | Kết quả |
|---|---|
| App TypeScript | Đạt, `tsc --noEmit` |
| App Jest | Đạt, 2 suites / 3 tests |
| App ESLint | Đạt, 0 lỗi; còn 49 cảnh báo trong source hiện tại |
| Android Release | Build thành công; APK `app_LUMAS/android/app/build/outputs/apk/release/app-release.apk` |
| Cài lên điện thoại | ADB cài thành công trên Samsung SM-A165F (`RF8Y805ET6Z`) |
| RTDB Rules Emulator | Đạt: đăng ký thiết bị, quyền owner/member, từ chối stranger sau khi claim, unlink |
| ESP32 PlatformIO | Build thành công cho ESP32 Dev Module, Flash 4 MB; app partition 1,476,445 / 2,031,616 byte (72.7%), RAM tĩnh 66,540 / 327,680 byte (20.3%) |
| UART | Không sửa `uart_protocol.cpp/.h`; SHA256 lần lượt `CE359FAF911207684112B1875F56A793BC129F9505FAC9B2081DB01A81E4DA23` và `54BDCE4D71434B68AAB8839F688A6EB749969EB5BBF3B9B5E8490401C7CAEB44` |

## Chưa xác minh / còn thiếu

- Chưa chạy ghép nối BLE, quét Wi-Fi hoặc điều khiển với ESP32 thật: máy tính chỉ thấy COM1 và COM5 Samsung, không thấy cổng serial của ESP32. Firmware mới chưa được nạp.
- SoftAP fallback chưa được triển khai. Để gửi thông tin Wi-Fi an toàn khi BLE không dùng được, cần xác định cách hiện diện vật lý cho thiết bị (ví dụ nút ghép nối và mã riêng trên nhãn); không bật AP mở không xác thực.
- Firebase Anonymous Authentication phải được bật trong Firebase Console trước khi ESP32 có thể tự đăng nhập. Mình chưa thay đổi cấu hình production.
- RTDB-only MVP chưa chứng minh được quyền sở hữu lần đầu bằng chữ ký/challenge. Rules hiện cho phép một tài khoản Firebase đã đăng nhập claim thiết bị chưa có owner; do đó có rủi ro tranh claim. Test chỉ xác nhận tài khoản khác bị từ chối sau khi thiết bị đã có owner. Chưa dùng để triển khai thương mại.
- BLE hiện mã hóa/bonding nhưng chưa có MITM hoặc xác nhận bằng nút vật lý. APK Release đang ký bằng debug keystore của dự án, chưa phải bản phát hành Play Store.
- APK đã được cài, nhưng chưa mở trên điện thoại để chụp/kiểm tra UI tương tác; tránh tạo hoạt động Firebase production ngoài phạm vi test Emulator. Vì chưa có ESP32, chưa thể xác nhận toàn bộ quy trình đầu-cuối.
