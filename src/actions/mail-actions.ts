import { getAdapter } from '@/gmail/adapters';
import type { GmailAdapter } from '@/gmail/gmail-adapter';
import { updateBadge } from '@/shared/badge';
import { askWorker, inExtension, type SendResult } from '@/shared/messages';
import type { Account, GmailMessage, MailAction } from '@/shared/types';
import { accountRepo, messageRepo } from '@/storage/repositories';

/** Thao tác có thể hoàn tác và thao tác ngược của nó. */
export const UNDO_ACTIONS: Partial<Record<MailAction, MailAction>> = { archive: 'unarchive', trash: 'untrash' };

const LABEL_EFFECTS: Record<MailAction, { add?: string; remove?: string }> = {
  markRead: { remove: 'UNREAD' },
  markUnread: { add: 'UNREAD' },
  star: { add: 'STARRED' },
  unstar: { remove: 'STARRED' },
  archive: { remove: 'INBOX' },
  unarchive: { add: 'INBOX' },
  trash: { add: 'TRASH', remove: 'INBOX' },
  untrash: { add: 'INBOX', remove: 'TRASH' },
};

/** Trạng thái của thư sau thao tác. */
export function withAction(message: GmailMessage, action: MailAction): GmailMessage {
  const { add, remove } = LABEL_EFFECTS[action];
  return {
    ...message,
    isRead: action === 'markRead' || (action !== 'markUnread' && message.isRead),
    isStarred: action === 'star' || (action !== 'unstar' && message.isStarred),
    labelIds: [...message.labelIds.filter((label) => label !== remove && label !== add), ...(add ? [add] : [])],
  };
}

const countsAsUnread = (message: GmailMessage) => !message.isRead && message.labelIds.includes('INBOX');

/** Gọi Gmail trước, chỉ cập nhật cache khi Gmail báo thành công. */
export async function applyMailAction(adapter: GmailAdapter, messages: GmailMessage[], action: MailAction): Promise<void> {
  const ids = messages.map((message) => message.id);
  await adapter.applyAction({ messageIds: ids, action });
  const cached = new Map((await messageRepo.getMany(ids)).map((message) => [message.id, message]));
  // Khi hoàn tác, bên gọi đưa vào bản chụp trước thao tác, nên phải tính lại trạng thái đang nằm ngoài INBOX.
  const undone = action === 'unarchive' ? 'archive' : action === 'untrash' ? 'trash' : undefined;
  const before = messages.map((message) => cached.get(message.id) ?? (undone ? withAction(message, undone) : message));
  const after = before.map((message) => withAction(message, action));

  if (action === 'archive' || action === 'trash') await messageRepo.deleteMany(ids);
  else if (action === 'unarchive' || action === 'untrash') await messageRepo.putMany(after);
  else await messageRepo.putMany(after.filter((message) => cached.has(message.id)));

  // Các con số là tổng của cả Gmail, lớn hơn cache, nên chỉ cộng trừ phần vừa đổi.
  for (const accountId of new Set(messages.map((message) => message.accountId))) {
    const shift = (counts: (message: GmailMessage) => boolean) => {
      const count = (list: GmailMessage[]) => list.filter((message) => message.accountId === accountId && counts(message)).length;
      return count(after) - count(before);
    };
    const account = await accountRepo.get(accountId);
    if (!account) continue;
    const { counts } = account;
    await accountRepo.update(accountId, {
      unreadCount: Math.max(0, account.unreadCount + shift(countsAsUnread)),
      ...(counts ? { counts: {
        ...counts,
        inbox: Math.max(0, counts.inbox + shift((message) => message.labelIds.includes('INBOX'))),
        starred: Math.max(0, counts.starred + shift((message) => message.isStarred)),
        trash: Math.max(0, counts.trash + shift((message) => message.labelIds.includes('TRASH'))),
      } } : {}),
    });
  }
  await updateBadge();
}

/** Làm qua service worker để đóng popup ngay sau khi bấm không làm mất thao tác. Báo lỗi bằng exception. */
export async function requestMailAction(account: Account, messages: GmailMessage[], action: MailAction): Promise<void> {
  if (account.provider !== 'google' || !inExtension()) return applyMailAction(getAdapter(account), messages, action);
  // Bỏ nội dung thư, vì chọn nhiều thư dài có thể vượt giới hạn dung lượng một message.
  const headers = messages.map((message) => ({ ...message, bodyText: '', bodyHtml: undefined, attachments: undefined }));
  const result = await askWorker<SendResult | undefined>({ type: 'mail-action', accountId: account.id, messages: headers, action });
  if (!result?.ok) throw new Error(result?.error ?? 'Chưa thực hiện được, hãy thử lại');
}

/** Lưu nội dung vừa tải vào thư đã có trong cache để lần sau mở là đọc được ngay. Không đụng tới trạng thái đọc, sao và nhãn. */
export async function cacheContent(messages: GmailMessage[]): Promise<void> {
  await Promise.all(messages.map(({ id, bodyText, bodyHtml, replyTo, rfcId, references, attachments }) =>
    messageRepo.update(id, { bodyText, bodyHtml, replyTo, rfcId, references, attachments })));
}

/** Đánh dấu đã đọc cả INBOX, gồm cả thư chưa tải về. Trả về ID để hoàn tác. */
export async function markAccountRead(adapter: GmailAdapter, accountId: string): Promise<string[]> {
  const ids = await adapter.markAllRead();
  const unread = (await messageRepo.list(accountId)).filter((message) => !message.isRead);
  await messageRepo.putMany(unread.map((message) => withAction(message, 'markRead')));
  await accountRepo.update(accountId, { unreadCount: 0 });
  await updateBadge();
  return ids;
}

export async function undoAccountRead(adapter: GmailAdapter, accountId: string, ids: string[]): Promise<void> {
  if (ids.length === 0) return;
  await adapter.applyAction({ messageIds: ids, action: 'markUnread' });
  await messageRepo.putMany((await messageRepo.getMany(ids)).map((message) => withAction(message, 'markUnread')));
  const account = await accountRepo.get(accountId);
  if (account) await accountRepo.update(accountId, { unreadCount: account.unreadCount + ids.length });
  await updateBadge();
}
