import { describe, expect, it } from 'vitest';
import type { Account, GmailMessage } from '@/shared/types';
import { hasOtherRecipients, replyDraft } from './reply';

const account: Account = { id: 'a', email: 'me@b.c', displayName: 'me', color: '', status: 'connected', unreadCount: 0 };
const message: GmailMessage = { id: 'm', accountId: 'a', threadId: 't', from: 'Lan <lan@b.c>', to: ['Me <ME@b.c>', 'hung@b.c'], cc: ['mai@b.c', 'Hung <hung@b.c>'], subject: 'Họp', snippet: '', bodyText: 'Dòng 1\nDòng 2', receivedAt: 0, isRead: true, isStarred: false, labelIds: [], rfcId: '<2@b.c>', references: '<1@b.c>' };

describe('replyDraft', () => {
  it('replies to the sender and keeps the thread', () => {
    const draft = replyDraft(message, account, false);
    expect(draft).toMatchObject({ to: 'Lan <lan@b.c>', cc: '', subject: 'Re: Họp', threadId: 't', inReplyTo: '<2@b.c>', references: '<1@b.c> <2@b.c>' });
    expect(draft.quote).toMatch(/Lan đã viết:\n> Dòng 1\n> Dòng 2$/);
    expect(replyDraft({ ...message, subject: 'RE: Họp', replyTo: 'nhom@b.c' }, account, false)).toMatchObject({ to: 'nhom@b.c', subject: 'RE: Họp' });
  });

  it('replies to everyone once, without the user', () => {
    expect(replyDraft(message, account, true).cc).toBe('hung@b.c, mai@b.c');
    expect(hasOtherRecipients({ ...message, to: ['me@b.c'], cc: [] }, account)).toBe(false);
  });

  it('continues own mail to its recipients and quotes HTML-only mail', () => {
    const draft = replyDraft({ ...message, from: 'me@b.c', to: ['lan@b.c'], cc: [], bodyText: '', bodyHtml: '<style>p{}</style><p>Chào</p><p>Lan</p>' }, account, false);
    expect(draft.to).toBe('lan@b.c');
    expect(draft.quote).toMatch(/> Chào\n> Lan$/);
  });
});
