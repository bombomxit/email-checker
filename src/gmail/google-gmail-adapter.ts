import type { GmailAdapter, InboxSnapshot } from './gmail-adapter';
import { GmailAdapterError } from './gmail-errors';
import { gmailFetch } from './gmail-http';
import { getAccessToken } from './google-auth';
import { buildRawMail } from './mime';
import { splitAddresses } from '@/shared/address';
import { INBOX_WINDOW } from '@/shared/constants';
import { mapLimit } from '@/shared/map-limit';
import type { Attachment, GmailMessage, MailAction, OutgoingMail } from '@/shared/types';

const USERINFO_API = 'https://www.googleapis.com/oauth2/v3/userinfo';
const USERINFO_TIMEOUT_MS = 5_000;
const FETCH_CONCURRENCY = 5;
/** Giới hạn của messages.batchModify. */
const MAX_BATCH = 500;
const MAX_READ_PAGES = 20;
const LIST_HEADERS = ['From', 'To', 'Cc', 'Subject'].map((name) => `&metadataHeaders=${name}`).join('');

type Header = { name: string; value: string };
type Part = { mimeType?: string; filename?: string; headers?: Header[]; body?: { data?: string; attachmentId?: string; size?: number }; parts?: Part[] };
export type GmailRawMessage = { id: string; threadId: string; internalDate?: string; snippet?: string; labelIds?: string[]; payload?: Part };

const LABEL_CHANGES: Record<Exclude<MailAction, 'trash'>, { addLabelIds?: string[]; removeLabelIds?: string[] }> = {
  markRead: { removeLabelIds: ['UNREAD'] },
  markUnread: { addLabelIds: ['UNREAD'] },
  star: { addLabelIds: ['STARRED'] },
  unstar: { removeLabelIds: ['STARRED'] },
  archive: { removeLabelIds: ['INBOX'] },
  unarchive: { addLabelIds: ['INBOX'] },
  untrash: { addLabelIds: ['INBOX'] },
};

export class GoogleGmailAdapter implements GmailAdapter {
  constructor(private readonly accountId: string, private readonly email: string) {}

  async getInbox(): Promise<InboxSnapshot> {
    const label = (id: string) => this.request<{ messagesUnread?: number; messagesTotal?: number }>(`/labels/${id}`);
    const [recentIds, unreadIds, starredIds, inbox, starred, sent, trash, profile] = await Promise.all([
      this.listIds(['INBOX'], INBOX_WINDOW),
      this.listIds(['INBOX', 'UNREAD'], 500),
      this.listIds(['INBOX', 'STARRED'], 500),
      label('INBOX'),
      label('STARRED'),
      label('SENT'),
      label('TRASH'),
      this.request<{ messagesTotal?: number }>('/profile'),
    ]);
    return {
      recentIds,
      unreadIds,
      starredIds,
      unreadCount: inbox.messagesUnread ?? unreadIds.length,
      counts: {
        inbox: inbox.messagesTotal ?? recentIds.length,
        starred: starred.messagesTotal ?? 0,
        sent: sent.messagesTotal ?? 0,
        trash: trash.messagesTotal ?? 0,
        all: profile.messagesTotal ?? 0,
      },
    };
  }

  async getMessages(ids: string[], detail: 'headers' | 'full' = 'full'): Promise<GmailMessage[]> {
    const query = detail === 'full' ? 'format=full' : `format=metadata${LIST_HEADERS}`;
    const messages = await mapLimit(ids, FETCH_CONCURRENCY, async (id) => {
      try {
        return normalizeMessage(await this.request<GmailRawMessage>(`/messages/${id}?${query}`), this.accountId, detail);
      } catch (error) {
        // Thư có thể bị xóa giữa lúc list và lúc get.
        if (error instanceof GmailAdapterError && error.code === 'not_found') return undefined;
        throw error;
      }
    });
    return messages.filter((message): message is GmailMessage => message !== undefined);
  }

  async applyAction({ messageIds, action }: { messageIds: string[]; action: MailAction }): Promise<void> {
    if (action === 'trash') {
      await mapLimit(messageIds, FETCH_CONCURRENCY, (id) => this.request(`/messages/${id}/trash`, { method: 'POST' }));
      return;
    }
    if (action === 'untrash') await mapLimit(messageIds, FETCH_CONCURRENCY, (id) => this.request(`/messages/${id}/untrash`, { method: 'POST' }));
    for (let start = 0; start < messageIds.length; start += MAX_BATCH) {
      await this.request('/messages/batchModify', { method: 'POST', body: JSON.stringify({ ids: messageIds.slice(start, start + MAX_BATCH), ...LABEL_CHANGES[action] }) });
    }
  }

  findIds({ query, before, limit }: { query: string; before?: number; limit: number }): Promise<string[]> {
    // Gmail hiểu ngày dạng chữ theo giờ PST, nên phải truyền giây.
    const q = before ? `${query} before:${Math.ceil(before / 1000)}` : query;
    return this.listIds([], limit, { q, includeSpamTrash: String(/\bin:(trash|spam)\b/.test(query)) });
  }

  async getThread(threadId: string): Promise<GmailMessage[]> {
    const thread = await this.request<{ messages?: GmailRawMessage[] }>(`/threads/${threadId}?format=full`);
    return (thread.messages ?? []).map((message) => normalizeMessage(message, this.accountId)).filter((message) => !message.labelIds.includes('TRASH') && !message.labelIds.includes('DRAFT'));
  }

  async getAttachment(messageId: string, attachmentId: string): Promise<Uint8Array<ArrayBuffer>> {
    const { data } = await this.request<{ data?: string }>(`/messages/${messageId}/attachments/${attachmentId}`);
    return decodeBytes(data ?? '');
  }

  async markAllRead(): Promise<string[]> {
    const changed = new Set<string>();
    for (let page = 0; page < MAX_READ_PAGES; page++) {
      const ids = await this.listIds(['INBOX', 'UNREAD'], MAX_BATCH);
      if (ids.length > 0) await this.applyAction({ messageIds: ids, action: 'markRead' });
      ids.forEach((id) => changed.add(id));
      if (ids.length < MAX_BATCH) break;
    }
    return [...changed];
  }

  /** Quyền userinfo.email đang có đã đủ để lấy ảnh. Xin thêm quyền profile sẽ bắt mọi tài khoản đăng nhập lại. */
  async getAvatarUrl(): Promise<string | undefined> {
    const token = await getAccessToken(this.accountId, this.email);
    const response = await fetch(USERINFO_API, { headers: { authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(USERINFO_TIMEOUT_MS) });
    if (!response.ok) throw new GmailAdapterError(`Google userinfo lỗi ${response.status}`, 'api_error');
    const { picture } = await response.json() as { picture?: string };
    return picture?.startsWith('https://') ? picture : undefined;
  }

  async send(mail: OutgoingMail): Promise<void> {
    await this.request('/messages/send', { method: 'POST', body: JSON.stringify({ raw: buildRawMail(this.email, mail), ...(mail.threadId ? { threadId: mail.threadId } : {}) }) }, false);
  }

  private async listIds(labelIds: string[], maxResults: number, extra: Record<string, string> = {}): Promise<string[]> {
    const params = new URLSearchParams({ maxResults: String(maxResults), fields: 'messages/id', ...extra });
    labelIds.forEach((id) => params.append('labelIds', id));
    const list = await this.request<{ messages?: { id: string }[] } | undefined>(`/messages?${params}`);
    return (list?.messages ?? []).map((item) => item.id);
  }

  private async request<T>(path: string, init?: RequestInit, retry = true): Promise<T> {
    const token = await getAccessToken(this.accountId, this.email);
    try {
      return await gmailFetch<T>(token, path, init, retry);
    } catch (error) {
      if (!(error instanceof GmailAdapterError) || error.code !== 'needs_reauth') throw error;
      return gmailFetch<T>(await getAccessToken(this.accountId, this.email, token), path, init, retry);
    }
  }
}

export function normalizeMessage(raw: GmailRawMessage, accountId: string, detail: 'headers' | 'full' = 'full'): GmailMessage {
  const header = (name: string) => findHeader(raw.payload, name);
  const labelIds = raw.labelIds ?? [];
  const allParts = flattenParts(raw.payload);
  const parts = allParts.filter((part) => !part.filename);
  const html = parts.find((part) => part.mimeType === 'text/html');
  return {
    id: raw.id,
    accountId,
    threadId: raw.threadId,
    from: header('from') ?? '',
    to: splitAddresses(header('to')),
    cc: splitAddresses(header('cc')),
    subject: header('subject') || '(không có tiêu đề)',
    snippet: decodeEntities(raw.snippet ?? ''),
    bodyText: decodeBody(parts.find((part) => part.mimeType === 'text/plain')),
    bodyHtml: html ? decodeBody(html) : undefined,
    receivedAt: Number(raw.internalDate ?? Date.now()),
    isRead: !labelIds.includes('UNREAD'),
    isStarred: labelIds.includes('STARRED'),
    labelIds,
    ...(detail === 'full' ? {
      replyTo: header('reply-to'),
      rfcId: header('message-id'),
      references: header('references'),
      attachments: allParts.flatMap(toAttachment),
    } : {}),
  };
}

function toAttachment(part: Part): Attachment[] {
  if (!part.body?.attachmentId) return [];
  const contentId = findHeader(part, 'content-id')?.replace(/^<|>$/g, '');
  if (!part.filename && !contentId) return [];
  return [{ id: part.body.attachmentId, filename: part.filename || 'anh-trong-thu', mimeType: part.mimeType ?? 'application/octet-stream', size: part.body.size ?? 0, contentId }];
}

const findHeader = (part: Part | undefined, name: string) => part?.headers?.find((item) => item.name.toLowerCase() === name)?.value;

const flattenParts = (part?: Part): Part[] => part ? [part, ...(part.parts ?? []).flatMap(flattenParts)] : [];

function decodeBytes(data: string): Uint8Array<ArrayBuffer> {
  return Uint8Array.from(atob(data.replace(/-/g, '+').replace(/_/g, '/')), (char) => char.charCodeAt(0));
}

function decodeBody(part?: Part): string {
  if (!part?.body?.data) return '';
  const bytes = decodeBytes(part.body.data);
  const charset = /charset="?([\w-]+)/i.exec(findHeader(part, 'content-type') ?? '')?.[1] ?? 'utf-8';
  try {
    return new TextDecoder(charset).decode(bytes);
  } catch {
    return new TextDecoder().decode(bytes);
  }
}

/** Snippet của Gmail đã HTML-escape. Service worker không có DOMParser nên tự giải mã. */
function decodeEntities(value: string): string {
  const named: Record<string, string> = { lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', amp: '&' };
  return value.replace(/&(?:#(\d{1,6})|(\w+));/g, (match, code: string | undefined, name: string | undefined) =>
    code ? String.fromCodePoint(Number(code)) : named[name ?? ''] ?? match);
}
