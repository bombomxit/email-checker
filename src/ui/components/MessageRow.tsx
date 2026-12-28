import { memo } from 'react';
import { Archive, Mail, MailOpen, Star, Trash2 } from 'lucide-react';
import { emailOf } from '@/shared/address';
import { inkOf } from '@/shared/constants';
import { senderName, shortTime } from '@/shared/format';
import type { Account, GmailMessage, MailAction } from '@/shared/types';
import { SenderAvatar } from './SenderAvatar';

type Props = {
  message: GmailMessage;
  /** Chỉ truyền khi danh sách trộn nhiều hộp thư. */
  account?: Account;
  checked: boolean;
  onOpen: (message: GmailMessage) => void;
  onCheck: (id: string) => void;
  onAct: (messages: GmailMessage[], action: MailAction) => void;
};

/** Các callback phải có identity cố định (useLatest) thì memo mới có tác dụng. */
export const MessageRow = memo(function MessageRow({ message, account, checked, onOpen, onCheck, onAct }: Props) {
  const sent = message.labelIds.includes('SENT');
  const person = sent ? `Tới ${message.to.map((address) => senderName(address)).join(', ')}` : senderName(message.from) || emailOf(message.from);
  const readLabel = message.isRead ? 'Đánh dấu chưa đọc' : 'Đánh dấu đã đọc';
  return <li className={`row ${message.isRead ? '' : 'unread'} ${checked ? 'checked' : ''}`} data-id={message.id}>
    <label className="row-check"><input type="checkbox" checked={checked} onChange={() => onCheck(message.id)} aria-label={`Chọn thư ${message.subject}`} /><SenderAvatar address={(sent ? message.to[0] : message.from) ?? ''} /></label>
    <button className="row-open" onClick={() => onOpen(message)}>
      <span className="row-line">
        <span className="row-person">{!message.isRead && <span className="sr-only">Chưa đọc. </span>}{person}</span>
        {message.isStarred && <Star className="star" size={13} fill="currentColor" aria-label="Có gắn sao" />}
        <time dateTime={new Date(message.receivedAt).toISOString()}>{shortTime(message.receivedAt)}</time>
      </span>
      <span className="row-line">
        <span className="row-text"><span className="row-subject">{message.subject}</span> <span className="row-snippet">{message.snippet}</span></span>
        {account && <span className="row-account"><i style={{ background: inkOf(account.color) }} />{account.displayName}</span>}
      </span>
    </button>
    <span className="row-actions">
      <button className="icon-button" title={message.isStarred ? 'Bỏ sao' : 'Gắn sao'} aria-label={message.isStarred ? 'Bỏ sao' : 'Gắn sao'} onClick={() => onAct([message], message.isStarred ? 'unstar' : 'star')}><Star size={15} fill={message.isStarred ? 'currentColor' : 'none'} /></button>
      <button className="icon-button" title={readLabel} aria-label={readLabel} onClick={() => onAct([message], message.isRead ? 'markUnread' : 'markRead')}>{message.isRead ? <Mail size={15} /> : <MailOpen size={15} />}</button>
      {message.labelIds.includes('INBOX') && <button className="icon-button" title="Lưu trữ" aria-label="Lưu trữ" onClick={() => onAct([message], 'archive')}><Archive size={15} /></button>}
      {!message.labelIds.includes('TRASH') && <button className="icon-button" title="Xóa" aria-label="Xóa" onClick={() => onAct([message], 'trash')}><Trash2 size={15} /></button>}
    </span>
  </li>;
});
