import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { classifyError, gmailFetch } from './gmail-http';

const reply = (status: number, body?: unknown) => new Response(body === undefined ? null : JSON.stringify(body), { status });
const quota = { error: { message: 'Quota exceeded', status: 'PERMISSION_DENIED', errors: [{ reason: 'rateLimitExceeded' }] } };

beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

describe('gmail http', () => {
  it('separates quota, permission and disabled API errors that all use 403', () => {
    expect(classifyError(403, quota)).toBe('quota_limited');
    expect(classifyError(403, { error: { errors: [{ reason: 'insufficientPermissions' }] } })).toBe('scope_denied');
    expect(classifyError(403, { error: { errors: [{ reason: 'accessNotConfigured' }] } })).toBe('api_disabled');
  });

  it('retries a 403 quota error and then succeeds', async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(reply(403, quota)).mockResolvedValueOnce(reply(200, { ok: 1 }));
    vi.stubGlobal('fetch', fetchMock);
    const result = gmailFetch('token', '/profile');
    await vi.runAllTimersAsync();
    expect(await result).toEqual({ ok: 1 });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('does not retry permission errors and accepts an empty success body', async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(reply(403, { error: { message: 'no' } })).mockResolvedValueOnce(reply(204));
    vi.stubGlobal('fetch', fetchMock);
    await expect(gmailFetch('token', '/profile')).rejects.toMatchObject({ code: 'scope_denied' });
    expect(await gmailFetch('token', '/messages/batchModify')).toBeUndefined();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('never repeats a request that must not run twice', async () => {
    const fetchMock = vi.fn().mockResolvedValue(reply(503));
    vi.stubGlobal('fetch', fetchMock);
    await expect(gmailFetch('token', '/messages/send', { method: 'POST' }, false)).rejects.toMatchObject({ code: 'temporary_error' });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
