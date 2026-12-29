export type AccountStatus='connected'|'syncing'|'needs_reauth'|'offline'|'error';
/** Tổng số thư từng mục do Gmail trả về, không phụ thuộc phần đã tải về máy. */
export interface MailCounts { inbox:number; starred:number; sent:number; trash:number; all:number; }
export interface Account { id:string; email:string; displayName:string; avatarUrl?:string; color:string; status:AccountStatus; unreadCount:number; lastSyncedAt?:number; provider?:'mock'|'google'; lastError?:string; /** Ngày của thư cũ nhất trong cửa sổ đã sync. Không có nghĩa là cả INBOX đã nằm trong cache. */ windowEnd?:number; counts?:MailCounts; /** Vị trí người dùng đã kéo tới. Chưa kéo lần nào thì không có. */ position?:number; }
export interface GmailLabel { id:string; accountId:string; name:string; color?:string; }
export interface Attachment { id:string; filename:string; mimeType:string; size:number; contentId?:string; }
/** attachments không có nghĩa là mới tải header, phải tải đủ nội dung trước khi đọc. */
export interface GmailMessage { id:string; accountId:string; threadId:string; from:string; to:string[]; subject:string; snippet:string; bodyText:string; bodyHtml?:string; receivedAt:number; isRead:boolean; isStarred:boolean; labelIds:string[]; cc?:string[]; replyTo?:string; rfcId?:string; references?:string; attachments?:Attachment[]; }
export interface OutgoingMail { to:string; cc:string; subject:string; body:string; threadId?:string; inReplyTo?:string; references?:string; }
export interface GmailThread { id:string; accountId:string; subject:string; messageIds:string[]; lastMessageAt:number; unreadCount:number; }
export interface SyncState { accountId:string; historyId?:string; cursor?:string; status:AccountStatus; lastAttemptAt?:number; lastSuccessAt?:number; errorMessage?:string; }
export type MailAction='markRead'|'markUnread'|'archive'|'trash'|'star'|'unstar'|'unarchive'|'untrash';
