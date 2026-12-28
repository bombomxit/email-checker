import { beforeEach, describe, expect, it, vi } from 'vitest';
import { GmailAdapterError } from '@/gmail/gmail-errors';
import { authorizeGoogle } from '@/gmail/google-auth';
import { resetDb } from '@/test/reset-db';
import { loadConnectState, runConnect } from './connect-flow';

vi.mock('@/gmail/google-auth', () => ({ authorizeGoogle: vi.fn(), saveToken: vi.fn(), revokeGoogle: vi.fn(async () => undefined), getAccessToken: vi.fn() }));

beforeEach(async () => { await resetDb(); sessionStorage.clear(); });

describe('connect flow', () => {
  it('leaves progress behind for the popup to pick up', async () => {
    vi.mocked(authorizeGoogle).mockResolvedValue({ email: 'me@gmail.com', token: { accessToken: 't', expiresAt: 1 } });
    const seen: unknown[] = [];
    const result = await runConnect(undefined, async () => { seen.push((await loadConnectState())?.phase); throw new Error('sync lỗi'); });
    expect(seen).toEqual(['syncing']);
    expect(result).toMatchObject({ phase: 'done', isNew: true });
    expect(await loadConnectState()).toEqual(result);
  });

  it('records why sign-in failed and which account to retry', async () => {
    vi.mocked(authorizeGoogle).mockRejectedValue(new GmailAdapterError('closed', 'oauth_cancelled'));
    const sync = vi.fn();
    await runConnect('me@gmail.com', sync);
    expect(await loadConnectState()).toMatchObject({ phase: 'error', code: 'oauth_cancelled', email: 'me@gmail.com' });
    expect(sync).not.toHaveBeenCalled();
  });
});
