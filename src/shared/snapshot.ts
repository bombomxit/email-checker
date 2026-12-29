import { accountRepo, messageRepo } from '@/storage/repositories';
import { kvGet, kvRemove, kvSet } from './kv';
import type { Account, GmailMessage } from './types';

/**
 * Bản chụp danh sách thư, lưu tách khỏi IndexedDB.
 * Khi sync đang ghi, popup phải chờ mới đọc được IndexedDB, nên cần một nguồn khác để vẽ ngay.
 * Lưu ở local để vừa mở trình duyệt đã có sẵn, không phải chờ lượt sync đầu tiên.
 */
export type Snapshot = { accounts: Account[]; messages: GmailMessage[] };

const SNAPSHOT_KEY = 'snapshot';

/** Bỏ nội dung thư, chỉ giữ phần đủ để hiện danh sách. Đây chỉ là bản dự phòng nên lỗi thì bỏ qua. */
export async function saveSnapshot(): Promise<void> {
  try {
    const [accounts, messages] = await Promise.all([accountRepo.list(), messageRepo.list()]);
    const headers = messages.map((message) => ({ ...message, bodyText: '', bodyHtml: undefined, attachments: undefined }));
    await kvSet('local', SNAPSHOT_KEY, { accounts, messages: headers } satisfies Snapshot);
  } catch { /* popup sẽ chờ IndexedDB như bình thường */ }
}

export const loadSnapshot = () => kvGet<Snapshot>('local', SNAPSHOT_KEY);
export const clearSnapshot = () => kvRemove('local', SNAPSHOT_KEY);
