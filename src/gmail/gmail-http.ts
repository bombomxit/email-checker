import { GmailAdapterError } from './gmail-errors';
import { retryDelay } from '@/sync/backoff';

const API = 'https://gmail.googleapis.com/gmail/v1/users/me';
const MAX_ATTEMPTS = 5;

type GoogleError = { error?: { message?: string; status?: string; errors?: { reason?: string }[]; details?: { reason?: string }[] } };

/** Gmail dùng 403 cho cả lỗi quota lẫn lỗi quyền, phải đọc reason mới phân biệt được. */
export function classifyError(status: number, body: GoogleError): string {
  const reasons = [body.error?.status, ...(body.error?.errors ?? []).map((item) => item.reason), ...(body.error?.details ?? []).map((item) => item.reason)].join(' ');
  if (status === 401) return 'needs_reauth';
  if (status === 404) return 'not_found';
  if (status === 429 || /rateLimitExceeded|RATE_LIMIT_EXCEEDED|quotaExceeded|RESOURCE_EXHAUSTED/i.test(reasons)) return 'quota_limited';
  if (/accessNotConfigured|SERVICE_DISABLED/i.test(reasons)) return 'api_disabled';
  if (status === 403) return 'scope_denied';
  return status >= 500 ? 'temporary_error' : 'api_error';
}

/** retry=false cho lệnh gửi thư: lỗi 5xx có thể xảy ra sau khi Gmail đã gửi, thử lại sẽ gửi hai lần. */
export async function gmailFetch<T>(token: string, path: string, init: RequestInit = {}, retry = true): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    const response = await fetch(`${API}${path}`, { ...init, headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' } });
    if (response.ok) {
      const text = await response.text();
      return (text ? JSON.parse(text) : undefined) as T;
    }
    const body = (await response.json().catch(() => ({}))) as GoogleError;
    const code = classifyError(response.status, body);
    const retryable = retry && (code === 'quota_limited' || code === 'temporary_error');
    if (!retryable || attempt + 1 >= MAX_ATTEMPTS) {
      throw new GmailAdapterError(`Gmail API lỗi ${response.status}${body.error?.message ? `: ${body.error.message}` : ''}`, code);
    }
    await new Promise((resolve) => setTimeout(resolve, retryDelay(attempt)));
  }
}
