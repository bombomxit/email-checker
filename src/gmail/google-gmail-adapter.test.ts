import { describe, expect, it } from 'vitest';
import { normalizeMessage } from './google-gmail-adapter';

const encode = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const utf8 = (text: string) => encode(new TextEncoder().encode(text));

describe('normalizeMessage', () => {
  it('decodes Vietnamese bodies nested in multipart mail and skips attachments', () => {
    const message = normalizeMessage({
      id: 'm', threadId: 't', internalDate: '5', snippet: 'Bố &amp; con &#39;chào&#39;', labelIds: ['INBOX', 'UNREAD', 'STARRED'],
      payload: {
        mimeType: 'multipart/mixed',
        headers: [{ name: 'From', value: 'Toàn <a@b.c>' }, { name: 'Subject', value: 'Báo cáo' }],
        parts: [
          { mimeType: 'text/html', filename: 'dinh-kem.html', body: { data: utf8('sai') } },
          { mimeType: 'multipart/related', parts: [{ mimeType: 'multipart/alternative', parts: [
            { mimeType: 'text/plain', body: { data: utf8('Đã nhận được thư') } },
            { mimeType: 'text/html', body: { data: utf8('<p>Đã nhận được thư</p>') } },
          ] }] },
        ],
      },
    }, 'acc');
    expect(message).toMatchObject({ bodyText: 'Đã nhận được thư', bodyHtml: '<p>Đã nhận được thư</p>', snippet: "Bố & con 'chào'", isRead: false, isStarred: true, receivedAt: 5 });
  });

  it('honours the declared charset', () => {
    const message = normalizeMessage({ id: 'm', threadId: 't', payload: { mimeType: 'text/plain', headers: [{ name: 'Content-Type', value: 'text/plain; charset="iso-8859-1"' }], body: { data: encode(Uint8Array.from([0x63, 0x61, 0x66, 0xe9])) } } }, 'acc');
    expect(message.bodyText).toBe('café');
  });

  it('lists attachments and inline images but not from header-only messages', () => {
    const raw = {
      id: 'm', threadId: 't',
      payload: { mimeType: 'multipart/mixed', headers: [{ name: 'To', value: '"Phạm, Lan" <lan@b.c>, hung@b.c' }, { name: 'Message-ID', value: '<1@b.c>' }], parts: [
        { mimeType: 'application/pdf', filename: 'Báo cáo.pdf', body: { attachmentId: 'a1', size: 2048 } },
        { mimeType: 'image/png', filename: '', headers: [{ name: 'Content-ID', value: '<logo>' }], body: { attachmentId: 'a2', size: 10 } },
      ] },
    };
    const full = normalizeMessage(raw, 'acc');
    expect(full.to).toEqual(['"Phạm, Lan" <lan@b.c>', 'hung@b.c']);
    expect(full.rfcId).toBe('<1@b.c>');
    expect(full.attachments).toEqual([
      { id: 'a1', filename: 'Báo cáo.pdf', mimeType: 'application/pdf', size: 2048, contentId: undefined },
      expect.objectContaining({ id: 'a2', contentId: 'logo' }),
    ]);
    expect(normalizeMessage(raw, 'acc', 'headers').attachments).toBeUndefined();
  });
});
