import { beforeEach, describe, expect, it, vi } from 'vitest';
import { authorizeGoogle, hasProfileAccess, saveToken } from '@/gmail/google-auth';
import { resetDb } from '@/test/reset-db';
import { accountRepo } from '@/storage/repositories';
import { accountService, suggestName } from './account-service';

vi.mock('@/gmail/google-auth', () => ({ authorizeGoogle: vi.fn(), saveToken: vi.fn(), revokeGoogle: vi.fn(async () => undefined), getAccessToken: vi.fn(), hasProfileAccess: vi.fn() }));

beforeEach(resetDb);

describe('account service', () => {
  it('adds and removes mock accounts independently', async () => {
    const a = await accountService.addMockAccount('a@gmail.com');
    const b = await accountService.addMockAccount('b@gmail.com');
    await accountService.removeAccount(a);
    expect(await accountService.listAccounts()).toEqual([expect.objectContaining({ id: b.id })]);
  });

  it('reconnects an existing Google account instead of duplicating it', async () => {
    const token = { accessToken: 't', expiresAt: 1 };
    vi.mocked(authorizeGoogle).mockResolvedValue({ email: 'Me@gmail.com', token });
    const first = await accountService.connectGoogle();
    await accountRepo.update(first.account.id, { avatarUrl: '' });
    vi.mocked(authorizeGoogle).mockResolvedValue({ email: 'me@gmail.com', token });
    const second = await accountService.connectGoogle('me@gmail.com');
    expect([first.isNew, second.isNew]).toEqual([true, false]);
    expect(second.account.id).toBe(first.account.id);
    expect(await accountService.listAccounts()).toHaveLength(1);
    expect((await accountRepo.get(first.account.id))?.avatarUrl).toBeUndefined();
    expect(saveToken).toHaveBeenLastCalledWith(first.account.id, token);
  });

  it('lists only Google mailboxes that lack photo access', async () => {
    const token = { accessToken: 't', expiresAt: 1 };
    await accountService.addMockAccount('demo@gmail.com');
    vi.mocked(authorizeGoogle).mockResolvedValueOnce({ email: 'old@gmail.com', token }).mockResolvedValueOnce({ email: 'full@gmail.com', token });
    const old = await accountService.connectGoogle();
    await accountService.connectGoogle();
    vi.mocked(hasProfileAccess).mockImplementation(async (id) => id !== old.account.id);
    expect(await accountService.listMissingPhotoAccess()).toEqual([old.account.id]);
  });

  it('keeps the dragged order through later updates and puts new mailboxes last', async () => {
    const emails = async () => (await accountService.listAccounts()).map((account) => account.email);
    const [a, b, c] = [await accountService.addMockAccount('a@gmail.com'), await accountService.addMockAccount('b@gmail.com'), await accountService.addMockAccount('c@gmail.com')];
    expect(await emails()).toEqual(['a@gmail.com', 'b@gmail.com', 'c@gmail.com']);
    await accountService.reorderAccounts([c.id, a.id, b.id]);
    await accountRepo.update(a.id, { unreadCount: 3, status: 'connected' });
    await accountService.addMockAccount('0-moi@gmail.com');
    expect(await emails()).toEqual(['c@gmail.com', 'a@gmail.com', 'b@gmail.com', '0-moi@gmail.com']);
  });

  it('suggests a readable name and an unused stamp colour', async () => {
    expect([suggestName('lan.pham@gmail.com'), suggestName('lan@congty.vn')]).toEqual(['lan.pham', 'Congty']);
    const a = await accountService.addMockAccount('a@gmail.com');
    const b = await accountService.addMockAccount('b@gmail.com');
    await accountService.removeAccount(a);
    const c = await accountService.addMockAccount('c@gmail.com');
    expect(c.color).not.toBe(b.color);
  });
});
