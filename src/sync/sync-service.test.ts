import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { accountService } from '@/accounts/account-service';
import type { GmailAdapter } from '@/gmail/gmail-adapter';
import { GmailAdapterError } from '@/gmail/gmail-errors';
import { INBOX_WINDOW } from '@/shared/constants';
import type { GmailMessage } from '@/shared/types';
import { accountRepo, messageRepo } from '@/storage/repositories';
import { resetDb } from '@/test/reset-db';
import { fillContent, syncAccount, syncAccounts } from './sync-service';

beforeEach(resetDb);
afterEach(() => { vi.useRealTimers(); });

const mail = (id: string, changes: Partial<GmailMessage> = {}): GmailMessage => ({ id, accountId: '', threadId: id, from: 'x@y.z', to: [], subject: id, snippet: '', bodyText: '', receivedAt: Date.now(), isRead: false, isStarred: false, labelIds: ['INBOX'], ...changes });

const unused = { findIds: async () => [], getThread: async () => [], getAttachment: async () => new Uint8Array(), markAllRead: async () => [], send: async () => undefined, getAvatarUrl: async (): Promise<string | undefined> => undefined };

function inboxAdapter(accountId: string, initial: GmailMessage[]) {
  const state = { mails: initial, unreadCount: undefined as number | undefined };
  const adapter: GmailAdapter = {
    getInbox: async () => {
      const unreadIds = state.mails.filter((item) => !item.isRead).map((item) => item.id);
      return { recentIds: state.mails.map((item) => item.id), unreadIds, starredIds: state.mails.filter((item) => item.isStarred).map((item) => item.id), unreadCount: state.unreadCount ?? unreadIds.length, counts: { inbox: 900, starred: 1, sent: 2, trash: 3, all: 906 } };
    },
    getMessages: vi.fn(async (ids: string[], detail = 'full') => state.mails.filter((item) => ids.includes(item.id)).map((item) => ({ ...item, accountId, ...(detail === 'full' ? { attachments: [] } : {}) }))),
    applyAction: async () => undefined,
    ...unused,
  };
  return { adapter, state };
}

describe('sync', () => {
  it('records where the downloaded inbox ends only when older mail exists', async () => {
    const account = await accountService.addMockAccount('a@gmail.com');
    const many = Array.from({ length: INBOX_WINDOW }, (_, index) => mail(`m${index}`, { receivedAt: 1_000 + index }));
    const { adapter, state } = inboxAdapter(account.id, many);
    await syncAccount(account.id, adapter);
    expect(adapter.getMessages).toHaveBeenLastCalledWith(expect.any(Array), 'headers');
    expect((await accountRepo.get(account.id))?.windowEnd).toBe(1_000);
    state.mails = many.slice(0, 3);
    await syncAccount(account.id, adapter);
    expect((await accountRepo.get(account.id))?.windowEnd).toBeUndefined();
  });

  it('fills in missing content a few messages at a time, unread first', async () => {
    const account = await accountService.addMockAccount('a@gmail.com');
    const many = Array.from({ length: 25 }, (_, index) => mail(`m${index}`, { receivedAt: 1_000 + index, isRead: index >= 12 }));
    const { adapter } = inboxAdapter(account.id, many);
    const filled = async () => (await messageRepo.list(account.id)).filter((item) => item.attachments);
    await syncAccount(account.id, adapter);
    await syncAccount(account.id, adapter);
    expect(await filled()).toHaveLength(0);
    await fillContent(account.id, adapter);
    expect((await filled()).map((item) => item.isRead)).toEqual(Array(10).fill(false));
    await fillContent(account.id, adapter);
    await fillContent(account.id, adapter);
    expect(await filled()).toHaveLength(25);
  });

  it('mirrors the inbox and downloads each message only once', async () => {
    const account = await accountService.addMockAccount('a@gmail.com');
    const { adapter, state } = inboxAdapter(account.id, [mail('1'), mail('2')]);
    state.unreadCount = 731;
    await syncAccount(account.id, adapter);
    expect(await accountRepo.get(account.id)).toMatchObject({ status: 'connected', unreadCount: 731, counts: { inbox: 900, all: 906 } });

    state.mails = [mail('2', { isRead: true, isStarred: true }), mail('3', { isRead: true })];
    await syncAccount(account.id, adapter);
    expect(adapter.getMessages).toHaveBeenLastCalledWith(['3'], 'full');
    expect((await messageRepo.list(account.id)).map((item) => item.id).sort()).toEqual(['2', '3']);
    expect(await messageRepo.get('2')).toMatchObject({ isRead: true, isStarred: true });
  });

  it('reports new mail only after the first sync and ignores old mail entering the window', async () => {
    const account = await accountService.addMockAccount('a@gmail.com');
    const { adapter, state } = inboxAdapter(account.id, [mail('1')]);
    expect(await syncAccount(account.id, adapter)).toEqual([]);
    state.mails = [mail('new'), mail('read', { isRead: true }), mail('old', { receivedAt: Date.now() - 86_400_000 }), ...state.mails];
    expect((await syncAccount(account.id, adapter)).map((item) => item.id)).toEqual(['new']);
    expect(await syncAccount(account.id, adapter)).toEqual([]);
  });

  it('isolates failures between accounts', async () => {
    const good = await accountService.addMockAccount('good@gmail.com');
    const expired = await accountService.addMockAccount('expired@gmail.com');
    const failing: GmailAdapter = { getInbox: async () => { throw new GmailAdapterError('expired', 'needs_reauth'); }, getMessages: async () => [], applyAction: async () => undefined, ...unused };
    const results = await syncAccounts([expired, good], (account) => account.id === expired.id ? failing : inboxAdapter(good.id, [mail('1')]).adapter);
    expect(results.map((result) => result.ok)).toEqual([false, true]);
    expect((await accountRepo.get(expired.id))?.status).toBe('needs_reauth');
    expect((await accountRepo.get(good.id))?.status).toBe('connected');
  });

  it('asks for the avatar once an hour and never lets it break a sync', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-28T09:05:00Z') });
    const account = await accountService.addMockAccount('a@gmail.com');
    const { adapter } = inboxAdapter(account.id, []);
    const getAvatarUrl = vi.fn(async (): Promise<string | undefined> => 'https://lh3.example/a');
    adapter.getAvatarUrl = getAvatarUrl;
    await syncAccount(account.id, adapter);
    vi.setSystemTime(new Date('2026-12-28T09:59:00Z'));
    await syncAccount(account.id, adapter);
    expect(getAvatarUrl).toHaveBeenCalledTimes(1);
    vi.setSystemTime(new Date('2026-12-28T10:00:00Z'));
    getAvatarUrl.mockRejectedValueOnce(new Error('offline'));
    await syncAccount(account.id, adapter);
    expect(getAvatarUrl).toHaveBeenCalledTimes(2);
    expect(await accountRepo.get(account.id)).toMatchObject({ status: 'connected', avatarUrl: 'https://lh3.example/a' });
    vi.setSystemTime(new Date('2026-12-28T11:00:00Z'));
    getAvatarUrl.mockResolvedValueOnce('https://lh3.example/new');
    await syncAccount(account.id, adapter);
    expect((await accountRepo.get(account.id))?.avatarUrl).toBe('https://lh3.example/new');
  });
});
