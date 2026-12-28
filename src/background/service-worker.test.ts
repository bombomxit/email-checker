import { afterEach, describe, expect, it, vi } from 'vitest';
import { accountRepo } from '@/storage/repositories';
import { syncAccounts } from '@/sync/sync-service';
import type { Account } from '@/shared/types';
import { ensureSyncAlarm, runScheduledSync } from './service-worker';

vi.mock('@/sync/sync-service', () => ({ syncAccounts: vi.fn() }));

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('background sync scheduling', () => {
  it('replaces the ten-second alarm with a thirty-second interval', async () => {
    const create = vi.fn(async () => undefined);
    vi.stubGlobal('chrome', { alarms: { get: vi.fn(async () => ({ periodInMinutes: 10 / 60 })), create } });
    await ensureSyncAlarm();
    expect(create).toHaveBeenCalledWith('gmail-sync', { periodInMinutes: 0.5 });
  });

  it('coalesces overlapping alarms and can start again after completion', async () => {
    const account = { id: 'a', provider: 'google', status: 'connected' } as Account;
    const expired = { id: 'b', provider: 'google', status: 'needs_reauth' } as Account;
    vi.spyOn(accountRepo, 'list').mockResolvedValue([account, expired]);
    let finish: (value: []) => void = () => undefined;
    vi.mocked(syncAccounts).mockImplementationOnce(() => new Promise((resolve) => { finish = resolve; })).mockResolvedValue([]);
    const first = runScheduledSync();
    const second = runScheduledSync();
    await vi.waitFor(() => expect(syncAccounts).toHaveBeenCalledTimes(1));
    expect(syncAccounts).toHaveBeenCalledWith([account]);
    finish([]);
    await Promise.all([first, second]);
    await runScheduledSync();
    expect(syncAccounts).toHaveBeenCalledTimes(2);
  });
});
