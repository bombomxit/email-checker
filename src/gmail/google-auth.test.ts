import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { authorizeGoogle, getAccessToken, parseRedirect, saveToken } from './google-auth';

const GMAIL = 'https://www.googleapis.com/auth/gmail.modify';
const redirect = (params: Record<string, string>) => `https://ext.chromiumapp.org/#${new URLSearchParams(params)}`;
const granted = redirect({ access_token: 'fresh', expires_in: '3600', scope: `${GMAIL} openid` });
const launchWebAuthFlow = vi.fn();

beforeEach(() => {
  const store: Record<string, unknown> = {};
  launchWebAuthFlow.mockReset().mockResolvedValue(granted);
  vi.stubEnv('VITE_GOOGLE_CLIENT_ID', 'client');
  vi.stubGlobal('chrome', {
    storage: { local: { get: async (key: string) => ({ [key]: store[key] }), set: async (values: object) => void Object.assign(store, values) } },
    identity: { getRedirectURL: () => 'https://ext.chromiumapp.org/', launchWebAuthFlow },
  });
  vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ emailAddress: 'me@gmail.com' }))));
});
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

describe('google auth', () => {
  it('rejects a redirect without the Gmail scope', () => {
    expect(() => parseRedirect(redirect({ access_token: 'x', scope: 'openid' }))).toThrow(expect.objectContaining({ code: 'scope_denied' }));
    expect(() => parseRedirect(redirect({ error: 'interaction_required' }))).toThrow(expect.objectContaining({ code: 'needs_reauth' }));
  });

  it('uses the stored token while it is valid', async () => {
    await saveToken('a', { accessToken: 'stored', expiresAt: Date.now() + 3_600_000 });
    expect(await getAccessToken('a', 'me@gmail.com')).toBe('stored');
    expect(launchWebAuthFlow).not.toHaveBeenCalled();
  });

  it('renews silently when the token expires or Google rejects it', async () => {
    await saveToken('a', { accessToken: 'stored', expiresAt: Date.now() - 1 });
    expect(await getAccessToken('a', 'me@gmail.com')).toBe('fresh');
    const { url, interactive } = launchWebAuthFlow.mock.calls[0][0];
    expect(interactive).toBe(false);
    expect(new URL(url).searchParams.get('prompt')).toBe('none');
    expect(new URL(url).searchParams.get('login_hint')).toBe('me@gmail.com');
    await getAccessToken('a', 'me@gmail.com', 'fresh');
    expect(launchWebAuthFlow).toHaveBeenCalledTimes(2);
  });

  it('never stores a token that belongs to another mailbox', async () => {
    await expect(getAccessToken('a', 'other@gmail.com')).rejects.toMatchObject({ code: 'needs_reauth' });
    await expect(authorizeGoogle('other@gmail.com')).rejects.toMatchObject({ code: 'account_mismatch' });
  });

  it('asks for sign-in again when Google needs interaction', async () => {
    launchWebAuthFlow.mockRejectedValue(new Error('User interaction required.'));
    await expect(getAccessToken('a', 'me@gmail.com')).rejects.toMatchObject({ code: 'needs_reauth' });
  });
});
