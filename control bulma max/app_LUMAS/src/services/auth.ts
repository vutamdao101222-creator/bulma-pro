export function authErrorMessage(error: unknown) {
  const code = (error as {code?: string})?.code;
  if (code === 'auth/email-already-in-use') return 'Email này đã được đăng ký.';
  if (code === 'auth/invalid-email') return 'Email không hợp lệ.';
  if (code === 'auth/weak-password') return 'Mật khẩu cần có ít nhất 6 ký tự.';
  if (code === 'auth/invalid-credential' || code === 'auth/user-not-found' || code === 'auth/wrong-password') return 'Email hoặc mật khẩu không đúng.';
  if (code === 'auth/network-request-failed') return 'Không thể kết nối mạng. Thử lại nhé.';
  if (code === 'auth/too-many-requests') return 'Bạn thử quá nhiều lần. Hãy chờ một chút rồi thử lại.';
  if (code === 'auth/invalid-phone-number') return 'Số điện thoại không hợp lệ. Dùng dạng +84...';
  if (code === 'auth/quota-exceeded') return 'Firebase đã hết hạn mức SMS hôm nay. Hãy thử lại sau.';
  if (code === 'auth/invalid-verification-code') return 'Mã OTP không đúng.';
  if (code === 'auth/session-expired') return 'Mã OTP đã hết hạn. Vui lòng gửi lại mã.';
  if (code === 'auth/captcha-check-failed') return 'Không xác thực được số điện thoại. Hãy thử lại.';
  if (code === 'auth/sign-in-cancelled') return 'Bạn đã hủy đăng nhập Google.';
  if (code === 'auth/account-exists-with-different-credential') return 'Email này đã dùng với phương thức đăng nhập khác.';
  if (code === 'database/permission-denied' || code === 'PERMISSION_DENIED') return 'Firebase từ chối truy cập hồ sơ. Hãy kiểm tra Realtime Database Rules.';
  return 'Có lỗi xảy ra. Vui lòng thử lại.';
}
