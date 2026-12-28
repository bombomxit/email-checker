import type { Account } from '@/shared/types';
import type { GmailAdapter } from './gmail-adapter';
import { GoogleGmailAdapter } from './google-gmail-adapter';
import { MockGmailAdapter } from './mock-gmail-adapter';

const adapters = new Map<string, GmailAdapter>();

export function getAdapter(account: Account): GmailAdapter {
  const existing = adapters.get(account.id);
  if (existing) return existing;
  const adapter = account.provider === 'google'
    ? new GoogleGmailAdapter(account.id, account.email)
    : new MockGmailAdapter(account.email, account.id);
  adapters.set(account.id, adapter);
  return adapter;
}
