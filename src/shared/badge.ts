import { accountRepo } from '@/storage/repositories';

export async function updateBadge(): Promise<void> {
  const action = globalThis.chrome?.action;
  if (!action) return;
  const accounts = await accountRepo.list();
  const unread = accounts.reduce((total, account) => total + account.unreadCount, 0);
  await action.setBadgeBackgroundColor({ color: '#1a2033' });
  await action.setBadgeText({ text: unread === 0 ? '' : unread > 999 ? '999+' : String(unread) });
}
