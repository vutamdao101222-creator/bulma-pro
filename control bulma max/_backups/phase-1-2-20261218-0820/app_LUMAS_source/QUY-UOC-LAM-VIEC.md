# QUY ƯỚC LÀM VIỆC LUMIAS

## 1. Nguyên tắc bắt buộc

- Giao diện phải bám ảnh mẫu theo bố cục, kích thước tương đối, khoảng cách, trạng thái có thiết bị và trạng thái chưa có thiết bị.
- Không dùng dữ liệu giả hoặc số lượng thiết bị hard-code để làm giao diện trông như đã có thiết bị.
- Mọi dữ liệu hiển thị trên dashboard phải đi từ Firebase Realtime Database theo đúng người dùng đang đăng nhập.
- Mọi nút có tác động phải thực hiện thao tác thật: đọc/ghi Firebase, gọi API hoặc chuyển màn hình có chức năng. Không chấp nhận nút chỉ đổi chữ hoặc hiện thông báo giả.
- Nếu thao tác chưa thể kết nối tới thiết bị thật, phải hiển thị rõ trạng thái `Chưa kết nối`/`Chờ thiết bị phản hồi`, không được báo thành công giả.

## 2. Quy ước dữ liệu Firebase

Nguồn dữ liệu thiết bị gồm hai lớp:

```text
users/{uid}/devices/{deviceId}
  deviceId
  linkedAt
  role

devices/{deviceId}
  meta
  status
  telemetry
  commands/{commandId}
```

- `users/{uid}/devices` là danh sách quyền sở hữu/liên kết của người dùng.
- `devices/{deviceId}` là dữ liệu thiết bị thật và trạng thái cập nhật từ firmware/backend.
- Dashboard chỉ được hiển thị các thiết bị có trong cả quyền liên kết của `uid` và dữ liệu thiết bị tương ứng.
- Nếu danh sách `users/{uid}/devices` rỗng hoặc thiết bị không tồn tại, bắt buộc hiển thị trạng thái “0 thiết bị”.
- Không được đọc toàn bộ `devices` rồi hiển thị cho mọi tài khoản.
- Lệnh điều khiển phải ghi vào `devices/{deviceId}/commands/{commandId}` kèm `requestedBy`, thời gian và trạng thái chờ phản hồi.

## 3. Quy ước code

- Tách màn hình, component và service Firebase thành file riêng; không nhồi toàn bộ logic vào `App.tsx`.
- Service chịu trách nhiệm đọc/ghi Firebase và chuyển lỗi thành lỗi có nghĩa.
- Component chỉ hiển thị state và gọi callback; không tự tạo dữ liệu thiết bị mẫu.
- Trạng thái bắt buộc phải có: loading, rỗng, có dữ liệu, lỗi kết nối và đang thực hiện thao tác.
- Tên biến phải thể hiện dữ liệu thật (`devices`, `linkedDeviceIds`, `commandPending`), không dùng tên gây hiểu nhầm như dữ liệu mẫu.

## 4. Quy trình kiểm thử bắt buộc

Trước khi báo hoàn thành:

1. Chạy TypeScript, test và build APK release.
2. Cài đúng một package `com.lumias` bằng ADB; gỡ bản package cũ nếu còn.
3. Chụp màn hình ADB trên thiết bị Android thật.
4. Kiểm tra tối thiểu hai trạng thái:
   - Tài khoản không có thiết bị: đúng giao diện ảnh mẫu thứ hai, có animation luồng khí.
   - Tài khoản có thiết bị: đúng giao diện ảnh mẫu thứ nhất, dữ liệu lấy từ Firebase.
5. Bấm từng nút chính và xác minh bằng dữ liệu hoặc màn hình thật:
   - thêm/liên kết thiết bị;
   - bật/tắt thiết bị;
   - các tab dashboard;
   - đăng nhập, đăng ký và đăng xuất.
6. Android phải giữ status bar và navigation bar của hệ thống; không dùng fullscreen để che lỗi bố cục.
7. Không được kết luận “đã xong” nếu chỉ build thành công nhưng chưa xem ảnh chụp trên thiết bị.

## 5. Tiêu chí bàn giao

- Có ảnh ADB hoặc bằng chứng kiểm thử cho trạng thái đã yêu cầu.
- Nêu rõ dữ liệu nào đã đọc/ghi vào Firebase.
- Nêu rõ phần nào còn phụ thuộc firmware/backend thiết bị thật.
- Không được tự ý tạo dữ liệu mẫu trong tài khoản người dùng để làm ảnh kiểm thử đẹp hơn.
