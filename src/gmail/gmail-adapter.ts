import type { GmailMessage, MailAction, MailCounts, OutgoingMail } from '@/shared/types';

export interface InboxSnapshot {
  /** Thư mới nhất trong INBOX, mới trước. */
  recentIds: string[];
  unreadIds: string[];
  starredIds: string[];
  /** Tổng số thư chưa đọc trong INBOX do Gmail trả về, không phụ thuộc cache. */
  unreadCount: number;
  counts: MailCounts;
}

export interface GmailAdapter {
  getInbox(): Promise<InboxSnapshot>;
  /** headers rẻ hơn 3 lần về quota, dùng cho danh sách. full có nội dung và file đính kèm. */
  getMessages(ids: string[], detail?: 'headers' | 'full'): Promise<GmailMessage[]>;
  /** Tìm bằng cú pháp tìm kiếm của Gmail, mới trước. before tính bằng mili giây. */
  findIds(input: { query: string; before?: number; limit: number }): Promise<string[]>;
  getThread(threadId: string): Promise<GmailMessage[]>;
  getAttachment(messageId: string, attachmentId: string): Promise<Uint8Array<ArrayBuffer>>;
  /** Đánh dấu đã đọc cả INBOX, trả về ID đã đổi để hoàn tác. */
  markAllRead(): Promise<string[]>;
  /** Ảnh đại diện của chính tài khoản, undefined khi không có. */
  getAvatarUrl(): Promise<string | undefined>;
  send(mail: OutgoingMail): Promise<void>;
  applyAction(input: { messageIds: string[]; action: MailAction }): Promise<void>;
}
