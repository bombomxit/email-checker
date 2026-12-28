import { beforeEach, describe, expect, it } from 'vitest';
import { accountService } from '@/accounts/account-service';
import { MockGmailAdapter } from '@/gmail/mock-gmail-adapter';
import { accountRepo, messageRepo } from '@/storage/repositories';
import { syncAccount } from '@/sync/sync-service';
import { resetDb } from '@/test/reset-db';
import { applyMailAction, cacheContent, markAccountRead, undoAccountRead, UNDO_ACTIONS } from './mail-actions';

beforeEach(resetDb);

async function setup() {
  const account = await accountService.addMockAccount('a@gmail.com');
  const adapter = new MockGmailAdapter(account.email, account.id);
  await syncAccount(account.id, adapter);
  // Gmail báo nhiều thư chưa đọc hơn số thư nằm trong cache.
  await accountRepo.update(account.id, { unreadCount: 100 });
  const pick = (...numbers: number[]) => messageRepo.getMany(numbers.map((number) => `${account.id}-m${number}`));
  return { account, adapter, pick, unread: async () => (await accountRepo.get(account.id))?.unreadCount };
}

describe('mail actions', () => {
  it('shifts the server unread total by the messages that really changed', async () => {
    const { account, adapter, pick, unread } = await setup();
    await applyMailAction(adapter, await pick(1, 3), 'markRead');
    expect((await messageRepo.get(`${account.id}-m1`))?.isRead).toBe(true);
    expect(await unread()).toBe(99);
    await applyMailAction(adapter, await pick(1), 'markUnread');
    expect(await unread()).toBe(100);
  });

  it('removes archived and trashed mail from the inbox cache', async () => {
    const { account, adapter, pick, unread } = await setup();
    await applyMailAction(adapter, await pick(1), 'archive');
    await applyMailAction(adapter, await pick(3), 'trash');
    expect((await messageRepo.list(account.id)).map((message) => message.id)).toEqual([`${account.id}-m2`, `${account.id}-m4`]);
    expect(await unread()).toBe(99);
  });

  it('puts archived and trashed mail back when undone', async () => {
    const { account, adapter, pick, unread } = await setup();
    for (const action of ['archive', 'trash'] as const) {
      const original = await pick(1);
      await applyMailAction(adapter, original, action);
      await applyMailAction(adapter, original, UNDO_ACTIONS[action]!);
      expect(await messageRepo.get(`${account.id}-m1`)).toEqual(original[0]);
      expect((await adapter.getInbox()).recentIds).toContain(`${account.id}-m1`);
      expect(await unread()).toBe(100);
    }
  });

  it('keeps the cache untouched when Gmail rejects the action', async () => {
    const { account, adapter, pick, unread } = await setup();
    adapter.applyAction = async () => { throw new Error('offline'); };
    await expect(applyMailAction(adapter, await pick(1), 'archive')).rejects.toThrow('offline');
    expect(await messageRepo.get(`${account.id}-m1`)).toBeDefined();
    expect(await unread()).toBe(100);
  });

  it('counts unread mail that is not cached and leaves it out of the cache', async () => {
    const { account, adapter, pick, unread } = await setup();
    const [template] = await pick(1);
    const old = { ...template, id: 'old' };
    await applyMailAction(adapter, [old], 'markRead');
    expect(await unread()).toBe(99);
    expect(await messageRepo.get('old')).toBeUndefined();
    await applyMailAction(adapter, [{ ...old, labelIds: ['SENT'] }], 'markRead');
    expect(await unread()).toBe(99);
    expect((await messageRepo.list(account.id))).toHaveLength(4);
  });

  it('marks a whole inbox as read and restores exactly those messages', async () => {
    const { account, adapter, pick, unread } = await setup();
    const ids = await markAccountRead(adapter, account.id);
    expect(ids).toEqual([`${account.id}-m1`, `${account.id}-m2`]);
    expect(await unread()).toBe(0);
    expect((await pick(1, 2)).every((message) => message.isRead)).toBe(true);
    await undoAccountRead(adapter, account.id, ids);
    expect(await unread()).toBe(2);
    expect((await pick(1, 2, 3)).map((message) => message.isRead)).toEqual([false, false, true]);
  });

  it('keeps the tab totals in step with each action and its undo', async () => {
    const { account, adapter, pick } = await setup();
    const totals = async () => { const counts = (await accountRepo.get(account.id))!.counts!; return [counts.inbox, counts.starred, counts.trash]; };
    expect(await totals()).toEqual([4, 1, 0]);
    const original = await pick(2);
    await applyMailAction(adapter, original, 'trash');
    expect(await totals()).toEqual([3, 1, 1]);
    await applyMailAction(adapter, original, 'untrash');
    await applyMailAction(adapter, await pick(2), 'star');
    expect(await totals()).toEqual([4, 2, 0]);
  });

  it('stores opened content without touching flags or adding uncached mail', async () => {
    const { account, pick } = await setup();
    const [message] = await pick(1);
    await cacheContent([{ ...message, isRead: true, bodyText: 'Đủ nội dung' }, { ...message, id: 'old' }]);
    expect(await messageRepo.get(message.id)).toMatchObject({ isRead: false, bodyText: 'Đủ nội dung' });
    expect(await messageRepo.list(account.id)).toHaveLength(4);
  });
});
