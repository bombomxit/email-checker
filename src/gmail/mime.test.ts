import { describe, expect, it } from 'vitest';
import { buildRawMail } from './mime';

const decode = (raw: string) => atob(raw.replace(/-/g, '+').replace(/_/g, '/'));
const utf8 = (base64: string) => new TextDecoder().decode(Uint8Array.from(atob(base64), (char) => char.charCodeAt(0)));
const unfoldWords = (value: string) => value.split(/\r\n /).map((word) => utf8(/^=\?UTF-8\?B\?(.*)\?=$/.exec(word)![1])).join('');
const mail = { to: 'lan@b.c', cc: '', subject: 'Chào', body: 'Nội dung' };

describe('buildRawMail', () => {
  it('keeps Vietnamese text intact in subject, names and body', () => {
    const subject = 'Báo cáo tiến độ dự án tháng mười hai và kế hoạch quý tới 🎉 cho cả nhóm';
    const body = `Chào Lan,\n${'Đã nhận được thư rồi nhé. '.repeat(20)}`;
    const raw = buildRawMail('me@b.c', { ...mail, subject, body, to: '"Phạm, Lan" <lan@b.c>, hung@b.c' });
    expect(raw).toMatch(/^[\w-]+$/);
    const [head, encodedBody] = decode(raw).split('\r\n\r\n');
    expect(head.split('\r\n').every((line) => line.length <= 78)).toBe(true);
    expect(unfoldWords(/Subject: ([\s\S]*?)\r\nMIME/.exec(head)![1])).toBe(subject);
    expect(head).toMatch(/To: =\?UTF-8\?B\?\S+\?= <lan@b\.c>,\r\n hung@b\.c/);
    expect(utf8(encodedBody.replace(/\r\n/g, ''))).toBe(body.replace(/\n/g, '\r\n'));
  });

  it('adds reply headers and blocks header injection', () => {
    const head = decode(buildRawMail('me@b.c', { ...mail, subject: 'Hi\r\nBcc: x@evil.test', to: 'lan@b.c\nBcc: y@evil.test', inReplyTo: '<1@b.c>', references: '<0@b.c> <1@b.c>' })).split('\r\n\r\n')[0];
    expect(head).toContain('In-Reply-To: <1@b.c>\r\nReferences: <0@b.c> <1@b.c>');
    expect(head).not.toMatch(/^Bcc:/m);
  });
});
