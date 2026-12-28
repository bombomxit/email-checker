import type { Account, GmailMessage } from '@/shared/types';

export type ViewId = 'unread' | 'inbox' | 'starred' | 'sent' | 'anywhere' | 'trash';
type View = { label: string; query: string; match: (message: GmailMessage) => boolean; count: (account: Account) => number | undefined };

const has = (label: string) => (message: GmailMessage) => message.labelIds.includes(label);
const inTrash = has('TRASH');

/** Thứ tự ở đây là thứ tự tab. Chưa đọc đứng đầu vì mục đích chính là kiểm tra thư chưa đọc. */
export const VIEWS: Record<ViewId, View> = {
  unread: { label: 'Chưa đọc', query: 'in:inbox is:unread', match: (message) => !message.isRead && has('INBOX')(message), count: (account) => account.unreadCount },
  inbox: { label: 'Hộp thư đến', query: 'in:inbox', match: has('INBOX'), count: (account) => account.counts?.inbox },
  starred: { label: 'Có sao', query: 'is:starred', match: (message) => message.isStarred && !inTrash(message), count: (account) => account.counts?.starred },
  sent: { label: 'Đã gửi', query: 'in:sent', match: (message) => has('SENT')(message) && !inTrash(message), count: (account) => account.counts?.sent },
  anywhere: { label: 'Mọi thư', query: '-in:chats', match: (message) => !inTrash(message) && !has('SPAM')(message), count: (account) => account.counts?.all },
  trash: { label: 'Thùng rác', query: 'in:trash', match: inTrash, count: (account) => account.counts?.trash },
};

/** Tổng của các hộp thư đang xem. undefined khi chưa hộp nào có số. */
export function countOf(view: ViewId, accounts: Account[]): number | undefined {
  const counts = accounts.map(VIEWS[view].count).filter((count) => count !== undefined);
  return counts.length > 0 ? counts.reduce((sum, count) => sum + count, 0) : undefined;
}

/** Vị trí đã tải tới của một tài khoản. before là ngày thư cũ nhất đã có, mili giây. */
export type Cursor = { started: boolean; done: boolean; before?: number; failed?: string };

/** Hộp thư đến và thư chưa đọc đã có sẵn phần đầu trong cache, các mục khác phải hỏi Gmail. */
export function initialCursor(account: Account, view: ViewId, query: string, cached: GmailMessage[]): Cursor {
  if (query) return { started: false, done: false };
  if (view === 'inbox') return { started: true, done: account.windowEnd === undefined, before: account.windowEnd };
  if (view === 'unread') {
    const dates = cached.filter((message) => message.accountId === account.id && !message.isRead).map((message) => message.receivedAt);
    return { started: true, done: dates.length >= account.unreadCount, before: dates.length > 0 ? Math.min(...dates) : undefined };
  }
  return { started: false, done: false };
}

export const newestFirst = (a: GmailMessage, b: GmailMessage) => b.receivedAt - a.receivedAt || a.id.localeCompare(b.id);

/** Cache có thể mới giữ phần đầu thư, không được làm mất nội dung đã tải để đọc. */
export function mergeCached(cached: GmailMessage, known?: GmailMessage): GmailMessage {
  if (cached.attachments || !known?.attachments) return cached;
  return { ...known, isRead: cached.isRead, isStarred: cached.isStarred, labelIds: cached.labelIds };
}

const matchesText = (message: GmailMessage, needle: string) => `${message.from} ${message.subject} ${message.snippet}`.toLowerCase().includes(needle);

type Selection = {
  accounts: Account[];
  cached: GmailMessage[];
  /** Thư đã tải hoặc đã thấy trong lần mở popup này. */
  known: Iterable<GmailMessage>;
  view: ViewId;
  query: string;
  /** ID do Gmail trả về cho từ khóa đang tìm. */
  hits: Set<string>;
  /** Thư vừa mở, giữ lại để nút thư trước và thư sau không mất chỗ khi thư chuyển sang đã đọc. */
  opened: Set<string>;
  cursors: Record<string, Cursor>;
};

/** Danh sách hiển thị, mới trước. */
export function selectMessages({ accounts, cached, known, view, query, hits, opened, cursors }: Selection): GmailMessage[] {
  const byId = new Map(accounts.map((account) => [account.id, account]));
  const cachedIds = new Set(cached.map((message) => message.id));
  // Thư INBOX nằm trong cửa sổ sync mà không còn trong cache nghĩa là đã bị chuyển đi ở nơi khác.
  const outside = [...known].filter((message) => !cachedIds.has(message.id)
    && (!message.labelIds.includes('INBOX') || message.receivedAt < (byId.get(message.accountId)?.windowEnd ?? -Infinity)));
  const needle = query.toLowerCase();
  // Tài khoản tải tới đâu thì chỉ hiện chung tới đó, nếu không danh sách gộp sẽ thiếu thư ở giữa.
  const frontier = query ? -Infinity : Math.max(-Infinity, ...accounts.map((account) => cursors[account.id]).filter((cursor) => cursor?.started && !cursor.done && !cursor.failed).map((cursor) => cursor.before ?? -Infinity));
  return [...cached, ...outside]
    .filter((message) => byId.has(message.accountId) && message.receivedAt >= frontier
      && (query ? hits.has(message.id) || (VIEWS.anywhere.match(message) && matchesText(message, needle)) : VIEWS[view].match(message) || (opened.has(message.id) && VIEWS.inbox.match(message))))
    .sort(newestFirst);
}

/** Tài khoản cần tải tiếp: chưa bắt đầu thì trước, sau đó là tài khoản đang chặn frontier. */
export function nextToLoad(accounts: Account[], cursors: Record<string, Cursor>): Account[] {
  const open = accounts.filter((account) => !cursors[account.id].done && !cursors[account.id].failed);
  const fresh = open.filter((account) => !cursors[account.id].started);
  if (fresh.length > 0) return fresh;
  const edge = Math.max(...open.map((account) => cursors[account.id].before ?? -Infinity));
  return open.filter((account) => (cursors[account.id].before ?? -Infinity) === edge);
}
