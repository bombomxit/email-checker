import type { GmailAdapter } from '@/gmail/gmail-adapter';
import { getAdapter } from '@/gmail/adapters';
import { GmailAdapterError } from '@/gmail/gmail-errors';
import { INBOX_WINDOW, UNREAD_WINDOW } from '@/shared/constants';
import { updateBadge } from '@/shared/badge';
import { errorMessage } from '@/shared/error-message';
import { withLock } from '@/shared/lock';
import { mapLimit } from '@/shared/map-limit';
import type { Account, GmailMessage } from '@/shared/types';
import { accountRepo, messageRepo, syncRepo } from '@/storage/repositories';

const ACCOUNT_CONCURRENCY = 2;
/** Gmail có thể giao thư trễ so với internalDate, nên nới mốc "thư mới" lùi lại. */
const NEW_MAIL_MARGIN_MS = 10 * 60_000;

/** Thư mới lẻ tẻ thì tải sẵn nội dung để mở là đọc được ngay. Lần đầu có tới 80 thư, tải hết sẽ dùng gần cạn quota mỗi phút. */
const FULL_DOWNLOAD_LIMIT = 10;

const hourOf = (time: number) => Math.floor(time / 3_600_000);

/** Ảnh đại diện chỉ để nhận ra hộp thư nên lỗi thì bỏ qua. Mỗi giờ hỏi lại Google một lần, chuỗi rỗng nghĩa là đã hỏi mà không có. */
async function refreshAvatar(account: Account, adapter: GmailAdapter): Promise<void> {
  const askedThisHour = account.lastSyncedAt !== undefined && hourOf(account.lastSyncedAt) === hourOf(Date.now());
  if (account.avatarUrl !== undefined && askedThisHour) return;
  const avatarUrl = await adapter.getAvatarUrl().catch(() => account.avatarUrl);
  await accountRepo.update(account.id, { avatarUrl: avatarUrl ?? '' });
}

export type SyncResult = { accountId: string; ok: boolean; error?: string; newMessages: GmailMessage[] };

export const accountLock = (accountId: string) => `sync:${accountId}`;

/** Đưa cache cục bộ về đúng trạng thái INBOX hiện tại, chỉ tải nội dung thư chưa có. */
export function syncAccount(accountId: string, adapter: GmailAdapter): Promise<GmailMessage[]> {
  return withLock(accountLock(accountId), async () => {
    const account = await accountRepo.get(accountId);
    if (!account) throw new Error('Account not found');
    const startedAt = Date.now();
    await accountRepo.update(accountId, { status: 'syncing' });
    try {
      const inbox = await adapter.getInbox();
      const wanted = [...new Set([...inbox.recentIds, ...inbox.unreadIds.slice(0, UNREAD_WINDOW)])];
      const cached = await messageRepo.list(accountId);
      const cachedIds = new Set(cached.map((message) => message.id));
      const wantedIds = new Set(wanted);

      // Ghi trạng thái ngay sau snapshot để không đè lên thao tác người dùng bấm trong lúc tải thư mới.
      const unread = new Set(inbox.unreadIds);
      const starred = new Set(inbox.starredIds);
      await messageRepo.deleteMany([...cachedIds].filter((id) => !wantedIds.has(id)));
      await messageRepo.putMany(cached
        .filter((message) => wantedIds.has(message.id))
        .filter((message) => message.isRead === unread.has(message.id) || message.isStarred !== starred.has(message.id))
        .map((message) => ({ ...message, isRead: !unread.has(message.id), isStarred: starred.has(message.id) })));

      const missing = wanted.filter((id) => !cachedIds.has(id));
      const loaded = await adapter.getMessages(missing, missing.length > FULL_DOWNLOAD_LIMIT ? 'headers' : 'full');
      await messageRepo.putMany(loaded);
      const recent = await messageRepo.getMany(inbox.recentIds);
      const windowEnd = inbox.recentIds.length >= INBOX_WINDOW && recent.length > 0 ? Math.min(...recent.map((message) => message.receivedAt)) : undefined;
      await accountRepo.update(accountId, { windowEnd, status: 'connected', unreadCount: inbox.unreadCount, counts: inbox.counts, lastSyncedAt: Date.now(), lastError: undefined });
      await syncRepo.put({ accountId, status: 'connected', lastAttemptAt: startedAt, lastSuccessAt: Date.now() });

      await refreshAvatar(account, adapter);

      const previousSync = account.lastSyncedAt;
      if (!previousSync) return [];
      return loaded.filter((message) => !message.isRead && message.receivedAt > previousSync - NEW_MAIL_MARGIN_MS);
    } catch (error) {
      const status = error instanceof GmailAdapterError && error.code === 'needs_reauth' ? 'needs_reauth' : 'error';
      const lastError = errorMessage(error);
      await accountRepo.update(accountId, { status, lastError });
      await syncRepo.put({ accountId, status, errorMessage: lastError, lastAttemptAt: startedAt, lastSuccessAt: account.lastSyncedAt });
      throw error;
    }
  });
}

/** Lần đầu chỉ có phần đầu thư, nên tải bù dần nội dung, thư chưa đọc trước. Chỉ gọi theo lịch nền, gọi dày hơn sẽ chạm quota. */
export function fillContent(accountId: string, adapter: GmailAdapter): Promise<void> {
  return withLock(accountLock(accountId), async () => {
    const ids = (await messageRepo.list(accountId))
      .filter((message) => !message.attachments)
      .sort((a, b) => Number(a.isRead) - Number(b.isRead))
      .slice(0, FULL_DOWNLOAD_LIMIT)
      .map((message) => message.id);
    if (ids.length > 0) await messageRepo.putMany(await adapter.getMessages(ids));
  });
}

/** Lỗi của một tài khoản không chặn tài khoản khác. */
export async function syncAccounts(accounts: Account[], resolve: (account: Account) => GmailAdapter = getAdapter): Promise<SyncResult[]> {
  const results = await mapLimit(accounts, ACCOUNT_CONCURRENCY, async (account): Promise<SyncResult> => {
    try {
      return { accountId: account.id, ok: true, newMessages: await syncAccount(account.id, resolve(account)) };
    } catch (error) {
      return { accountId: account.id, ok: false, error: errorMessage(error), newMessages: [] };
    }
  });
  await updateBadge();
  return results;
}
