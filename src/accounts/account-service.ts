import { authorizeGoogle, hasProfileAccess, revokeGoogle, saveToken } from '@/gmail/google-auth';
import { ACCOUNT_COLORS } from '@/shared/constants';
import { updateBadge } from '@/shared/badge';
import { withLock } from '@/shared/lock';
import { clearSnapshot, saveSnapshot } from '@/shared/snapshot';
import type { Account } from '@/shared/types';
import { accountRepo } from '@/storage/repositories';
import { accountLock } from '@/sync/sync-service';

const PERSONAL_DOMAIN = /^(gmail|googlemail)\.com$/i;

/** Gmail cá nhân lấy phần trước @, mail công ty lấy tên miền. */
export function suggestName(email: string): string {
  const [local, domain = ''] = email.split('@');
  if (!domain || PERSONAL_DOMAIN.test(domain)) return local;
  const company = domain.split('.')[0];
  return company.charAt(0).toUpperCase() + company.slice(1);
}

async function createAccount(email: string, provider: 'mock' | 'google'): Promise<Account> {
  const accounts = await accountRepo.list();
  const account: Account = {
    id: `acct-${crypto.randomUUID()}`,
    email,
    displayName: suggestName(email),
    color: ACCOUNT_COLORS.find((color) => !accounts.some((account) => account.color === color)) ?? ACCOUNT_COLORS[accounts.length % ACCOUNT_COLORS.length],
    status: 'connected',
    unreadCount: 0,
    provider,
  };
  await accountRepo.put(account);
  return account;
}

export const accountService = {
  listAccounts: () => accountRepo.list(),
  addMockAccount: (email: string) => createAccount(email, 'mock'),

  /** Thêm tài khoản mới, hoặc cấp lại token nếu email đã có. */
  async connectGoogle(email?: string): Promise<{ account: Account; isNew: boolean }> {
    const authorized = await authorizeGoogle(email);
    const existing = (await accountRepo.list()).find((account) => account.provider === 'google' && account.email.toLowerCase() === authorized.email.toLowerCase());
    const account = existing ?? await createAccount(authorized.email, 'google');
    await saveToken(account.id, authorized.token);
    await accountRepo.update(account.id, { status: 'connected', lastError: undefined, avatarUrl: undefined });
    return { account, isNew: !existing };
  },

  /** ID các hộp thư chưa được Google cho xem ảnh đại diện. */
  async listMissingPhotoAccess(): Promise<string[]> {
    const google = (await accountRepo.list()).filter((account) => account.provider === 'google');
    const granted = await Promise.all(google.map((account) => hasProfileAccess(account.id)));
    return google.filter((_, index) => !granted[index]).map((account) => account.id);
  },

  updateAccount: (id: string, changes: Pick<Account, 'displayName' | 'color'>) => accountRepo.update(id, changes),

  async reorderAccounts(ids: string[]): Promise<void> {
    await accountRepo.reorder(ids);
    await saveSnapshot();
  },

  async removeAccount(account: Account): Promise<void> {
    if (account.provider === 'google') await revokeGoogle(account.id).catch(() => undefined);
    await withLock(accountLock(account.id), () => accountRepo.delete(account.id));
    await Promise.all([updateBadge(), clearSnapshot().catch(() => undefined)]);
  },
};
