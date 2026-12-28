import { askWorker, inExtension, type SyncSummary } from '@/shared/messages';
import type { Account } from '@/shared/types';
import { syncAccounts } from './sync-service';

/** Trong extension thì để service worker sync, vì popup đóng là mất context. */
export async function requestSync(accounts: Account[]): Promise<SyncSummary[]> {
  const demo = accounts.filter((account) => account.provider !== 'google');
  const google = accounts.filter((account) => account.provider === 'google');
  const demoResults = await syncAccounts(demo);
  if (google.length === 0) return demoResults;
  const googleResults = inExtension()
    ? await askWorker<SyncSummary[]>({ type: 'sync-now', accountIds: google.map((account) => account.id) })
    : await syncAccounts(google);
  return [...demoResults, ...googleResults];
}
