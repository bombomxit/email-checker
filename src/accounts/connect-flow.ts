import { kvGet, kvRemove, kvSet } from '@/shared/kv';
import { errorMessage } from '@/shared/error-message';
import { GmailAdapterError } from '@/gmail/gmail-errors';
import type { Account } from '@/shared/types';
import { accountService } from './account-service';

/**
 * Cửa sổ Google lấy focus làm popup đóng, nên service worker giữ luồng đăng nhập
 * và ghi tiến trình vào đây để popup mở lại đọc tiếp.
 */
export type ConnectState =
  | { phase: 'waiting'; email?: string }
  | { phase: 'syncing'; accountId: string }
  | { phase: 'done'; accountId: string; isNew: boolean }
  | { phase: 'error'; code: string; text: string; email?: string };

export const CONNECT_KEY = 'connect';
export const loadConnectState = () => kvGet<ConnectState>('session', CONNECT_KEY);
export const setConnectState = (state: ConnectState) => kvSet('session', CONNECT_KEY, state);
export const clearConnectState = () => kvRemove('session', CONNECT_KEY);

export async function runConnect(email: string | undefined, sync: (account: Account) => Promise<unknown>): Promise<ConnectState> {
  await setConnectState({ phase: 'waiting', email });
  let result: ConnectState;
  try {
    const { account, isNew } = await accountService.connectGoogle(email);
    await setConnectState({ phase: 'syncing', accountId: account.id });
    // Tài khoản đã vào được, lỗi tải thư lần đầu hiện ngay ở tài khoản đó.
    await sync(account).catch(() => undefined);
    result = { phase: 'done', accountId: account.id, isNew };
  } catch (error) {
    result = { phase: 'error', code: error instanceof GmailAdapterError ? error.code : 'unknown', text: errorMessage(error), email };
  }
  await setConnectState(result);
  return result;
}
