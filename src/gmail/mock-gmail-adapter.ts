import type { GmailAdapter, InboxSnapshot } from './gmail-adapter';
import { withAction } from '@/actions/mail-actions';
import type { GmailMessage, MailAction, OutgoingMail } from '@/shared/types';

type Sample = { from: string; subject: string; body: string; html?: string; minutesAgo: number; isRead?: boolean; isStarred?: boolean };

const SAMPLES: Sample[] = [
  { from: 'GitHub <noreply@example.com>', subject: 'Build main đã chạy xong', body: 'Pipeline trên nhánh main hoàn tất trong 3 phút 12 giây.\nTất cả 128 test đều qua.\n\nXem chi tiết: https://example.com/build/128', minutesAgo: 12, isStarred: true },
  { from: 'Lan Phạm <lan@example.com>', subject: 'Biên bản họp sáng nay', body: 'Mình gửi lại biên bản họp.\n\nViệc cần chốt trong tuần:\n1. Lịch phát hành bản 2.4\n2. Người trực cuối tuần\n3. Ngân sách máy chủ quý tới\n\nMọi người xem rồi phản hồi trước 17:00 nhé.', minutesAgo: 95 },
  { from: 'Ngân hàng <thongbao@example.com>', subject: 'Sao kê tháng 12 đã sẵn sàng', body: 'Sao kê tài khoản tháng 12 đã có trong mục Tài liệu.', html: '<div style="font-family:Arial;padding:24px"><h2 style="margin:0 0 12px">Sao kê tháng 12</h2><p>Sao kê tài khoản tháng 12 đã có trong mục <b>Tài liệu</b>.</p></div>', minutesAgo: 1_500, isRead: true },
  { from: 'Hùng Trần <hung@example.com>', subject: 'Ảnh chuyến đi Đà Lạt', body: 'Ảnh ở trong thư mục chung rồi nhé, chọn tấm nào in thì đánh dấu lại.', minutesAgo: 5_800, isRead: true },
];

const seed = (accountId: string, email: string): GmailMessage[] => SAMPLES.map((sample, index) => ({
  id: `${accountId}-m${index + 1}`,
  accountId,
  threadId: `${accountId}-t${index + 1}`,
  from: sample.from,
  to: [email],
  subject: sample.subject,
  snippet: sample.body.replace(/\s+/g, ' '),
  bodyText: sample.body,
  bodyHtml: sample.html,
  receivedAt: Date.now() - sample.minutesAgo * 60_000,
  isRead: sample.isRead ?? false,
  isStarred: sample.isStarred ?? false,
  labelIds: ['INBOX'],
  attachments: [],
}));

const matchesOperator = (message: GmailMessage, term: string): boolean => {
  if (term.startsWith('-')) return true;
  if (term === 'in:inbox') return message.labelIds.includes('INBOX');
  if (term === 'in:sent') return message.labelIds.includes('SENT');
  if (term === 'in:trash') return message.labelIds.includes('TRASH');
  if (term === 'is:unread') return !message.isRead;
  if (term === 'is:starred') return message.isStarred;
  return `${message.from} ${message.subject} ${message.bodyText}`.toLowerCase().includes(term.toLowerCase());
};

export class MockGmailAdapter implements GmailAdapter {
  private messages: GmailMessage[];

  constructor(private readonly email: string, private readonly accountId: string) {
    this.messages = seed(accountId, email);
  }

  async getInbox(): Promise<InboxSnapshot> {
    const inbox = this.messages.filter((message) => message.labelIds.includes('INBOX'));
    const unreadIds = inbox.filter((message) => !message.isRead).map((message) => message.id);
    return {
      recentIds: inbox.map((message) => message.id),
      unreadIds,
      starredIds: inbox.filter((message) => message.isStarred).map((message) => message.id),
      unreadCount: unreadIds.length,
      counts: {
        inbox: inbox.length,
        starred: this.messages.filter((message) => message.isStarred && !message.labelIds.includes('TRASH')).length,
        sent: this.messages.filter((message) => message.labelIds.includes('SENT')).length,
        trash: this.messages.filter((message) => message.labelIds.includes('TRASH')).length,
        all: this.messages.length,
      },
    };
  }

  async getMessages(ids: string[]): Promise<GmailMessage[]> {
    return this.messages.filter((message) => ids.includes(message.id));
  }

  async findIds({ query, before, limit }: { query: string; before?: number; limit: number }): Promise<string[]> {
    const terms = query.split(/\s+/).filter(Boolean);
    return this.messages
      .filter((message) => (before === undefined || message.receivedAt < before) && terms.every((term) => matchesOperator(message, term)))
      .filter((message) => terms.includes('in:trash') || !message.labelIds.includes('TRASH'))
      .sort((a, b) => b.receivedAt - a.receivedAt)
      .slice(0, limit)
      .map((message) => message.id);
  }

  async getThread(threadId: string): Promise<GmailMessage[]> {
    return this.messages.filter((message) => message.threadId === threadId).sort((a, b) => a.receivedAt - b.receivedAt);
  }

  async getAttachment(): Promise<Uint8Array<ArrayBuffer>> {
    return new Uint8Array();
  }

  async markAllRead(): Promise<string[]> {
    const ids = this.messages.filter((message) => !message.isRead && message.labelIds.includes('INBOX')).map((message) => message.id);
    await this.applyAction({ messageIds: ids, action: 'markRead' });
    return ids;
  }

  async getAvatarUrl(): Promise<undefined> { return undefined; }

  async send(mail: OutgoingMail): Promise<void> {
    const id = `${this.accountId}-sent-${this.messages.length + 1}`;
    this.messages.push({
      id, accountId: this.accountId, threadId: mail.threadId ?? id, from: this.email, to: [mail.to], subject: mail.subject, snippet: mail.body.slice(0, 120),
      bodyText: mail.body, receivedAt: Date.now(), isRead: true, isStarred: false, labelIds: ['SENT'], attachments: [],
    });
  }

  async applyAction({ messageIds, action }: { messageIds: string[]; action: MailAction }): Promise<void> {
    this.messages = this.messages.map((message) => messageIds.includes(message.id) ? withAction(message, action) : message);
  }
}
