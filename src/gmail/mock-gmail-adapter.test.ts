import { describe, expect, it } from 'vitest';
import { MockGmailAdapter } from './mock-gmail-adapter';

describe('mock gmail', () => {
  it('reflects actions in the inbox snapshot', async () => {
    const adapter = new MockGmailAdapter('one@gmail.com', 'a');
    expect((await adapter.getInbox()).unreadIds).toEqual(['a-m1', 'a-m2']);
    await adapter.applyAction({ messageIds: ['a-m1'], action: 'markRead' });
    await adapter.applyAction({ messageIds: ['a-m2'], action: 'archive' });
    const inbox = await adapter.getInbox();
    expect(inbox.unreadCount).toBe(0);
    expect(inbox.recentIds).toEqual(['a-m1', 'a-m3', 'a-m4']);
  });
});
