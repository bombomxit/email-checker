import { describe, expect, it } from 'vitest';
import type { Account, GmailMessage } from '@/shared/types';
import { countOf, initialCursor, mergeCached, nextToLoad, selectMessages, VIEWS, type Cursor } from './feed';

const account = (id: string, changes: Partial<Account> = {}): Account => ({ id, email: `${id}@b.c`, displayName: id, color: '', status: 'connected', unreadCount: 0, ...changes });
const mail = (id: string, accountId: string, receivedAt: number, changes: Partial<GmailMessage> = {}): GmailMessage => ({ id, accountId, threadId: id, from: 'x', to: [], subject: id, snippet: '', bodyText: '', receivedAt, isRead: true, isStarred: false, labelIds: ['INBOX'], ...changes });
const base = { view: 'inbox' as const, query: '', hits: new Set<string>(), opened: new Set<string>(), known: [] as GmailMessage[], cursors: {} as Record<string, Cursor> };
const ids = (messages: GmailMessage[]) => messages.map((message) => message.id);

describe('feed', () => {
  it('merges accounts only down to the point every account has loaded', () => {
    const accounts = [account('a', { windowEnd: 100 }), account('b', { windowEnd: 10 })];
    const cached = [mail('a1', 'a', 200), mail('a2', 'a', 100), mail('b1', 'b', 150), mail('b2', 'b', 50), mail('b3', 'b', 10)];
    const cursors = Object.fromEntries(accounts.map((item) => [item.id, initialCursor(item, 'inbox', '', cached)]));
    expect(ids(selectMessages({ ...base, accounts, cached, cursors }))).toEqual(['a1', 'b1', 'a2']);
    expect(nextToLoad(accounts, cursors)).toEqual([accounts[0]]);
    cursors.a.done = true;
    expect(ids(selectMessages({ ...base, accounts, cached, cursors }))).toEqual(['a1', 'b1', 'a2', 'b2', 'b3']);
  });

  it('drops mail that left the synced window elsewhere but keeps older mail', () => {
    const accounts = [account('a', { windowEnd: 100 })];
    const known = [mail('archived-elsewhere', 'a', 150), mail('older', 'a', 50)];
    expect(ids(selectMessages({ ...base, accounts, cached: [mail('a1', 'a', 200)], known }))).toEqual(['a1', 'older']);
  });

  it('keeps a mail in the unread view while it is being read', () => {
    const accounts = [account('a')];
    const cached = [mail('new', 'a', 3, { isRead: false }), mail('opened', 'a', 2), mail('read', 'a', 1)];
    expect(ids(selectMessages({ ...base, view: 'unread', accounts, cached, opened: new Set(['opened']) }))).toEqual(['new', 'opened']);
  });

  it('knows whether every unread mail is already cached', () => {
    const cached = [mail('u', 'a', 5, { isRead: false })];
    expect(initialCursor(account('a', { unreadCount: 1 }), 'unread', '', cached).done).toBe(true);
    expect(initialCursor(account('a', { unreadCount: 9 }), 'unread', '', cached)).toMatchObject({ done: false, before: 5 });
  });

  it('shows Gmail hits and local matches when searching, without trash', () => {
    const accounts = [account('a')];
    const cached = [mail('Báo cáo', 'a', 3), mail('other', 'a', 2)];
    const known = [mail('hit', 'a', 1, { labelIds: [] }), mail('Báo cáo cũ', 'a', 1, { labelIds: ['TRASH'] })];
    expect(ids(selectMessages({ ...base, accounts, cached, known, query: 'báo', hits: new Set(['hit']) }))).toEqual(['Báo cáo', 'hit']);
  });

  it('puts unread first and adds up the totals Gmail reports', () => {
    expect(Object.keys(VIEWS).slice(0, 2)).toEqual(['unread', 'inbox']);
    const counts = { inbox: 900, starred: 1, sent: 2, trash: 3, all: 906 };
    const accounts = [account('a', { unreadCount: 4, counts }), account('b', { unreadCount: 3, counts }), account('c')];
    expect([countOf('unread', accounts), countOf('inbox', accounts)]).toEqual([7, 1_800]);
    expect(countOf('inbox', [account('c')])).toBeUndefined();
  });

  it('keeps downloaded content when the cache only has headers', () => {
    const full = mail('m', 'a', 1, { isRead: false, bodyText: 'Nội dung', attachments: [] });
    expect(mergeCached(mail('m', 'a', 1), full)).toMatchObject({ isRead: true, bodyText: 'Nội dung', attachments: [] });
    expect(mergeCached(full, mail('m', 'a', 1))).toBe(full);
  });
});
