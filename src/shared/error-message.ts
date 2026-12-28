import { GmailAdapterError } from '@/gmail/gmail-errors';

const MESSAGES: Record<string, string> = {
  oauth_cancelled: 'Đã hủy đăng nhập Google',
  oauth_not_configured: 'Thiếu Google OAuth Client ID trong bản build',
  identity_unavailable: 'Hãy mở từ extension đã cài để đăng nhập Google',
  oauth_in_progress: 'Đang có cửa sổ Google mở, hãy hoàn tất hoặc đóng cửa sổ đó',
  needs_reauth: 'Phiên Google hết hạn, hãy kết nối lại tài khoản',
  scope_denied: 'Google chưa cấp quyền Gmail, hãy kết nối lại và đồng ý quyền đọc thư',
  quota_limited: 'Gmail đang giới hạn tốc độ, hãy thử lại sau 1 phút',
  api_disabled: 'Gmail API chưa bật trong Google Cloud project',
};

export function errorMessage(error: unknown): string {
  if (error instanceof GmailAdapterError) return MESSAGES[error.code] ?? error.message;
  return error instanceof Error ? error.message : 'Có lỗi không xác định';
}
