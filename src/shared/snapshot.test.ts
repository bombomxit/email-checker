import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { accountRepo, messageRepo } from '@/storage/repositories';
import { resetDb } from '@/test/reset-db';
import { clearSnapshot, loadSnapshot, saveSnapshot } from './snapshot';
import type { Account, GmailMessage } from './types';

const account: Account = { id: 'a', email: 'a@gmail.com', displayName: 'a', color: '#000', status: 'connected', unreadCount: 1 };
const message: GmailMessage = { id: 'm', accountId: 'a', threadId: 't', from: 'x@y.vn', to: [], subject: 'Tiêu đề', snippet: 'Trích', bodyText: 'Nội dung', bodyHtml: '<p>Nội dung</p>', attachments: [], receivedAt: 1, isRead: false, isStarred: false, labelIds: ['INBOX'] };

beforeEach(async () => {
  await resetDb();
  const store: Record<string, unknown> = {};
  vi.stubGlobal('chrome', { storage: { session: {
    get: async (key: string) => ({ [key]: store[key] }),
    set: async (values: object) => void Object.assign(store, JSON.parse(JSON.stringify(values))),
    remove: async (key: string) => { delete store[key]; },
  } } });
});
afterEach(() => vi.unstubAllGlobals());

it('keeps enough to draw the list but no mail content', async () => {
  await accountRepo.put(account);
  await messageRepo.putMany([message]);
  await saveSnapshot();
  const snapshot = await loadSnapshot();
  expect(snapshot?.accounts).toEqual([account]);
  expect(snapshot?.messages[0]).toMatchObject({ id: 'm', subject: 'Tiêu đề', snippet: 'Trích', isRead: false });
  expect(JSON.stringify(snapshot)).not.toContain('Nội dung');
  // Thiếu attachments thì màn đọc biết phải tải nội dung.
  expect(snapshot?.messages[0].attachments).toBeUndefined();
  await clearSnapshot();
  expect(await loadSnapshot()).toBeUndefined();
});

it('never fails a sync when the snapshot cannot be stored', async () => {
  vi.stubGlobal('chrome', { storage: { session: { set: async () => { throw new Error('quota'); } } } });
  await expect(saveSnapshot()).resolves.toBeUndefined();
});
