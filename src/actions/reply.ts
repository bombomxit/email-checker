import { emailOf, splitAddresses } from '@/shared/address';
import { fullTime, senderName } from '@/shared/format';
import type { Draft } from '@/shared/popup-state';
import type { Account, GmailMessage } from '@/shared/types';

const sameAddress = (a: string, b: string) => emailOf(a).toLowerCase() === emailOf(b).toLowerCase();

/** Thư chỉ có HTML thì lấy phần chữ để trích dẫn. */
function plainBody(message: GmailMessage): string {
  if (message.bodyText.trim() || !message.bodyHtml) return message.bodyText;
  const document = new DOMParser().parseFromString(message.bodyHtml.replace(/<(br|\/p|\/div|\/tr|\/h\d|\/li)\b[^>]*>/gi, '$&\n'), 'text/html');
  document.querySelectorAll('style,script').forEach((node) => node.remove());
  return (document.body.textContent ?? '').replace(/[ \t\u00a0]+/g, ' ').replace(/\s*\n\s*/g, '\n').trim();
}

export function replyDraft(message: GmailMessage, account: Account, replyAll: boolean): Draft {
  const isOwn = sameAddress(message.from, account.email);
  const to = isOwn ? message.to : splitAddresses(message.replyTo ?? message.from);
  const others = replyAll ? [...(isOwn ? [] : message.to), ...(message.cc ?? [])] : [];
  const cc = others.filter((address, index) => !sameAddress(address, account.email)
    && !to.some((item) => sameAddress(item, address))
    && others.findIndex((item) => sameAddress(item, address)) === index);
  return {
    accountId: account.id,
    to: to.join(', '),
    cc: cc.join(', '),
    subject: /^re:/i.test(message.subject) ? message.subject : `Re: ${message.subject}`,
    body: '',
    quote: `${fullTime(message.receivedAt)}, ${senderName(message.from)} đã viết:\n${plainBody(message).split('\n').map((line) => `> ${line}`).join('\n')}`,
    threadId: message.threadId,
    inReplyTo: message.rfcId,
    references: [message.references, message.rfcId].filter(Boolean).join(' ') || undefined,
  };
}

export const hasOtherRecipients = (message: GmailMessage, account: Account) => replyDraft(message, account, true).cc !== '';
