import { useEffect, useRef, useState } from 'react';
import { Archive, ArrowLeft, ChevronDown, ChevronUp, Download, ExternalLink, Inbox, Mail, Paperclip, Reply, ReplyAll, RotateCcw, Star, Trash2 } from 'lucide-react';
import { hasOtherRecipients } from '@/actions/reply';
import { getAdapter } from '@/gmail/adapters';
import { emailOf } from '@/shared/address';
import { errorMessage } from '@/shared/error-message';
import { fileSize, fullTime, senderName, shortTime } from '@/shared/format';
import { gmailThreadUrl } from '@/shared/gmail-url';
import { draftKeyOf, loadDraft } from '@/shared/popup-state';
import type { Account, Attachment, GmailMessage, MailAction } from '@/shared/types';
import { CopyEmail } from './CopyEmail';
import { SafeEmailBody } from './SafeEmailBody';
import { SenderAvatar } from './SenderAvatar';
import { AccountStamp, Postmark } from './Stamp';

/** Lướt nhanh qua thì chưa tính là đã đọc. */
const READ_AFTER_MS = 1_000;

type Props = {
  id: string;
  account: Account;
  message?: GmailMessage;
  previous?: GmailMessage;
  next?: GmailMessage;
  onLoaded: (messages: GmailMessage[]) => void;
  onOpen: (message: GmailMessage) => void;
  onAct: (messages: GmailMessage[], action: MailAction) => void;
  onReply: (message: GmailMessage, all: boolean) => void;
  onBack: () => void;
  onError: (text: string) => void;
};

export function ReadView({ id, account, message, previous, next, onLoaded, onOpen, onAct, onReply, onBack, onError }: Props) {
  const [thread, setThread] = useState<GmailMessage[]>([]);
  const [failure, setFailure] = useState<string>();
  const [attempt, setAttempt] = useState(0);
  const [hasDraft, setHasDraft] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const full = message?.attachments ? message : undefined;

  useEffect(() => {
    let active = true;
    setFailure(undefined);
    scrollRef.current?.focus({ preventScroll: true });
    const load = async () => {
      const adapter = getAdapter(account);
      const opened = message ?? (await adapter.getMessages([id]))[0];
      if (!opened) throw new Error('Thư này không còn trong Gmail');
      const conversation = await adapter.getThread(opened.threadId);
      // Thư trong thùng rác không nằm trong cuộc trò chuyện trả về, phải tải riêng.
      const loaded = conversation.some((item) => item.id === id) ? conversation : [...conversation, ...await adapter.getMessages([id])];
      if (!active) return;
      setThread(loaded);
      onLoaded(loaded);
      setHasDraft(Boolean(await loadDraft(draftKeyOf(opened))));
    };
    load().catch((error) => { if (active) setFailure(errorMessage(error)); });
    return () => { active = false; };
  }, [id, attempt]);

  useEffect(() => {
    if (!message || message.isRead) return;
    const timer = setTimeout(() => onAct([message], 'markRead'), READ_AFTER_MS);
    return () => clearTimeout(timer);
  }, [id, message === undefined]);

  const others = thread.filter((item) => item.id !== id);
  const before = others.filter((item) => item.receivedAt < (message?.receivedAt ?? 0));
  const after = others.filter((item) => item.receivedAt >= (message?.receivedAt ?? 0));
  const act = (action: MailAction) => { if (message) onAct([message], action); };
  const inInbox = message?.labelIds.includes('INBOX');
  const inTrash = message?.labelIds.includes('TRASH');

  return <section className="view read-view" aria-label="Nội dung thư">
    <div className="toolbar">
      <button className="icon-button" aria-label="Quay lại danh sách" title="Quay lại (Esc)" onClick={onBack}><ArrowLeft size={18} /></button>
      <span className="toolbar-gap" />
      {inTrash
        ? <button className="tool" onClick={() => act('untrash')}><RotateCcw size={15} />Khôi phục</button>
        : <>
          {inInbox
            ? <button className="tool" disabled={!message} title="Lưu trữ (E)" onClick={() => act('archive')}><Archive size={15} />Lưu trữ</button>
            : message && !message.labelIds.includes('SENT') && <button className="tool" onClick={() => act('unarchive')}><Inbox size={15} />Về hộp thư đến</button>}
          <button className="tool" disabled={!message} title="Xóa (#)" onClick={() => act('trash')}><Trash2 size={15} />Xóa</button>
        </>}
      <button className="tool" disabled={!message} title="Đánh dấu chưa đọc rồi quay lại (U)" onClick={() => { act('markUnread'); onBack(); }}><Mail size={15} />Chưa đọc</button>
      <button className="icon-button" disabled={!message} aria-pressed={message?.isStarred} aria-label={message?.isStarred ? 'Bỏ sao' : 'Gắn sao'} title={message?.isStarred ? 'Bỏ sao (S)' : 'Gắn sao (S)'} onClick={() => act(message?.isStarred ? 'unstar' : 'star')}><Star className={message?.isStarred ? 'star' : ''} size={17} fill={message?.isStarred ? 'currentColor' : 'none'} /></button>
      {account.provider === 'google' && message && <a className="icon-button" aria-label="Mở trong Gmail" title="Mở trong Gmail" href={gmailThreadUrl(account.email, message.threadId)} target="_blank" rel="noreferrer"><ExternalLink size={16} /></a>}
      <span className="toolbar-end">
        <button className="icon-button" disabled={!previous} aria-label="Thư trước" title="Thư trước (K)" onClick={() => previous && onOpen(previous)}><ChevronUp size={18} /></button>
        <button className="icon-button" disabled={!next} aria-label="Thư sau" title="Thư sau (J)" onClick={() => next && onOpen(next)}><ChevronDown size={18} /></button>
      </span>
    </div>

    <div className="letter-scroll" ref={scrollRef} tabIndex={-1} key={id}>
      {message && <header className="letter-head">
        <div className="letter-text">
          <h1>{message.subject}</h1>
          <div className="letter-people">
            <SenderAvatar address={message.from} size={36} />
            <div>
              <p className="letter-from"><strong>{senderName(message.from)}</strong> <span>{emailOf(message.from)}</span> <CopyEmail email={emailOf(message.from)} onError={onError} /></p>
              <p className="letter-to">Tới {message.to.map(senderName).join(', ') || account.email}{message.cc && message.cc.length > 0 && `, đồng gửi ${message.cc.map(senderName).join(', ')}`}</p>
            </div>
          </div>
          <p className="sr-only">{fullTime(message.receivedAt)}, hộp thư {account.displayName}</p>
        </div>
        <div className="letter-post" title={`${fullTime(message.receivedAt)}\n${account.email}`}><Postmark at={message.receivedAt} /><AccountStamp account={account} size={46} /></div>
      </header>}

      {before.length > 0 && <Earlier messages={before} label={`${before.length} thư trước trong cuộc trò chuyện`} onOpen={onOpen} />}
      {full
        ? <Letter message={full} account={account} onError={onError} />
        : failure
          ? <div className="empty" role="alert"><h2>Chưa mở được thư</h2><p>{failure}</p><button className="button" onClick={() => setAttempt((count) => count + 1)}>Thử lại</button></div>
          : <div className="letter-loading" role="status"><span className="sr-only">Đang tải nội dung thư</span><i /><i /><i /><i /></div>}
      {after.length > 0 && <Earlier messages={after} label={`${after.length} thư sau trong cuộc trò chuyện`} onOpen={onOpen} />}
    </div>

    {full && !inTrash && <footer className="reply-bar">
      <button className="button button-primary" title="Trả lời (R)" onClick={() => onReply(full, false)}><Reply size={15} />{hasDraft ? 'Viết tiếp trả lời' : 'Trả lời'}</button>
      {!hasDraft && hasOtherRecipients(full, account) && <button className="button" title="Trả lời tất cả (A)" onClick={() => onReply(full, true)}><ReplyAll size={15} />Trả lời tất cả</button>}
      {failure && <span className="reply-note">Chưa tải được các thư khác trong cuộc trò chuyện</span>}
    </footer>}
  </section>;
}

function Earlier({ messages, label, onOpen }: { messages: GmailMessage[]; label: string; onOpen: (message: GmailMessage) => void }) {
  return <ul className="conversation" aria-label={label}>{messages.map((item) => <li key={item.id}>
    <button onClick={() => onOpen(item)}><strong>{senderName(item.from)}</strong><span>{item.snippet}</span><time>{shortTime(item.receivedAt)}</time></button>
  </li>)}</ul>;
}

function Letter({ message, account, onError }: { message: GmailMessage; account: Account; onError: (text: string) => void }) {
  const [images, setImages] = useState<Record<string, string>>();
  const [busy, setBusy] = useState<string>();
  const attachments = message.attachments ?? [];
  const isInline = (item: Attachment) => Boolean(item.contentId && message.bodyHtml?.includes(`cid:${item.contentId}`));
  const files = attachments.filter((item) => !isInline(item));

  const fetchBlob = async (item: Attachment) => new Blob([await getAdapter(account).getAttachment(message.id, item.id)], { type: item.mimeType });

  useEffect(() => {
    const inline = attachments.filter((item) => isInline(item) && item.mimeType.startsWith('image/'));
    const urls: string[] = [];
    let active = true;
    void Promise.all(inline.map(async (item) => {
      const url = URL.createObjectURL(await fetchBlob(item));
      urls.push(url);
      return [item.contentId!, url] as const;
    })).then((entries) => { if (active && entries.length > 0) setImages(Object.fromEntries(entries)); }, () => { if (active) onError('Chưa tải được ảnh trong thư'); });
    return () => { active = false; urls.forEach((url) => URL.revokeObjectURL(url)); };
  }, [message.id]);

  const download = async (item: Attachment) => {
    setBusy(item.id);
    try {
      const url = URL.createObjectURL(await fetchBlob(item));
      const link = document.createElement('a');
      link.href = url;
      link.download = item.filename;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch (error) {
      onError(`Chưa tải được ${item.filename}: ${errorMessage(error)}`);
    } finally {
      setBusy(undefined);
    }
  };

  return <>
    {files.length > 0 && <ul className="files" aria-label="File đính kèm">{files.map((item) => <li key={item.id}>
      <button disabled={busy === item.id} title={`Tải ${item.filename}`} onClick={() => void download(item)}><Paperclip size={14} /><span>{item.filename}</span><small>{busy === item.id ? 'Đang tải' : fileSize(item.size)}</small><Download size={14} /></button>
    </li>)}</ul>}
    {message.bodyHtml || message.bodyText.trim()
      ? <SafeEmailBody key={message.id} html={message.bodyHtml} text={message.bodyText} images={images} />
      : <p className="email-plain email-none">Thư này không có nội dung chữ.</p>}
  </>;
}
