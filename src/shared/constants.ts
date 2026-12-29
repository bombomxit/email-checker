/** Màu mực in tem, đều đủ tương phản với chữ trắng. Đỏ dành riêng cho thư chưa đọc. */
export const ACCOUNT_COLORS = ['#2f5aa8', '#1c7a6b', '#7b4aa3', '#b0406f', '#8a5a14', '#4f7327', '#1f7391', '#56617a'];
/** Tài khoản thêm từ bản cũ còn mang màu ngoài bảng này. */
export const inkOf = (color: string) => ACCOUNT_COLORS.includes(color) ? color : ACCOUNT_COLORS[0];
export const SYNC_ALARM_NAME = 'gmail-sync';
export const SYNC_INTERVAL_MINUTES = 0.5;
/** Gmail cho 6.000 quota unit/phút/user, mỗi messages.get format=full tốn 60 unit. */
export const INBOX_WINDOW = 40;
export const UNREAD_WINDOW = 40;
export const AUTHOR = { name: 'Sammy Dev', url: 'https://github.com/bombomxit' };
