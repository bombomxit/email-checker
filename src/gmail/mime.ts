import { splitAddresses } from '@/shared/address';
import type { OutgoingMail } from '@/shared/types';

const encoder = new TextEncoder();
/** RFC 2047 giới hạn mỗi dòng có encoded-word là 76 ký tự. 39 byte vừa đủ chỗ cho cả tên header ở dòng đầu. */
const WORD_BYTES = 39;

function toBase64(text: string): string {
  let binary = '';
  for (const byte of encoder.encode(text)) binary += String.fromCharCode(byte);
  return btoa(binary);
}

const oneLine = (value: string) => value.replace(/[\r\n]+/g, ' ').trim();

function encodeHeader(value: string): string {
  const clean = oneLine(value);
  if (/^[\x20-\x7e]*$/.test(clean)) return clean;
  const words: string[] = [''];
  for (const char of clean) {
    if (encoder.encode(words[words.length - 1] + char).length > WORD_BYTES) words.push('');
    words[words.length - 1] += char;
  }
  return words.map((word) => `=?UTF-8?B?${toBase64(word)}?=`).join('\r\n ');
}

function encodeAddresses(value: string): string {
  return splitAddresses(oneLine(value)).map((address) => {
    const [, name, email] = /^(.*?)\s*(<[^<>]+>)$/.exec(address) ?? [];
    if (!email || !name) return address;
    return `${encodeHeader(/^[\x20-\x7e]*$/.test(name) ? name : name.replace(/^"|"$/g, ''))} ${email}`;
  }).join(',\r\n ');
}

/** Dựng thư text/plain UTF-8 rồi mã hóa base64url đúng dạng messages.send cần. */
export function buildRawMail(from: string, mail: OutgoingMail): string {
  const headers = [
    `From: ${oneLine(from)}`,
    `To: ${encodeAddresses(mail.to)}`,
    ...(mail.cc.trim() ? [`Cc: ${encodeAddresses(mail.cc)}`] : []),
    `Subject: ${encodeHeader(mail.subject)}`,
    ...(mail.inReplyTo ? [`In-Reply-To: ${oneLine(mail.inReplyTo)}`] : []),
    ...(mail.references ? [`References: ${oneLine(mail.references)}`] : []),
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset=UTF-8',
    'Content-Transfer-Encoding: base64',
  ];
  const body = toBase64(mail.body.replace(/\r?\n/g, '\r\n')).replace(/.{76}/g, '$&\r\n');
  return btoa(`${headers.join('\r\n')}\r\n\r\n${body}`).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
