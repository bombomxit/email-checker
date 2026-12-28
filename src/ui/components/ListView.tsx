import { useEffect, useMemo, useRef, type RefObject } from 'react';
import { Archive, CheckCheck, Mail, MailOpen, RefreshCw, Search, Star, Trash2, X } from 'lucide-react';
import { dayGroup, shortTime, tabCount } from '@/shared/format';
import type { Account, GmailMessage, MailAction } from '@/shared/types';
import { countOf, VIEWS, type ViewId } from '@/ui/feed';
import type { Feed } from '@/ui/use-feed';
import { ConfirmButton } from './ConfirmButton';
import { MessageRow } from './MessageRow';

type Props = {
  feed: Feed;
  accounts: Account[];
  scope: Account[];
  view: ViewId;
  search: string;
  syncing: boolean;
  checkedIds: string[];
  searchRef: RefObject<HTMLInputElement | null>;
  hidden: boolean;
  onView: (view: ViewId) => void;
  onSearch: (text: string) => void;
  onSync: () => void;
  onMarkAllRead: () => void;
  onOpen: (message: GmailMessage) => void;
  onCheck: (id: string) => void;
  onClearChecked: () => void;
  onAct: (messages: GmailMessage[], action: MailAction) => void;
};

export function ListView({ feed, accounts, scope, view, search, syncing, checkedIds, searchRef, hidden, onView, onSearch, onSync, onMarkAllRead, onOpen, onCheck, onClearChecked, onAct }: Props) {
  const endRef = useRef<HTMLDivElement>(null);
  const merged = scope.length > 1;
  const byId = useMemo(() => new Map(accounts.map((account) => [account.id, account])), [accounts]);
  const checked = feed.messages.filter((message) => checkedIds.includes(message.id));
  const unread = countOf('unread', scope) ?? 0;
  const lastSync = Math.max(0, ...scope.map((account) => account.lastSyncedAt ?? 0));

  const days = new Map<string, GmailMessage[]>();
  for (const message of feed.messages) {
    const day = dayGroup(message.receivedAt);
    const group = days.get(day);
    if (group) group.push(message);
    else days.set(day, [message]);
  }

  // Tạo lại observer sau mỗi lần tải, để trang chưa đầy màn hình thì tự tải tiếp.
  useEffect(() => {
    const end = endRef.current;
    if (!end || hidden || feed.loading || !feed.canLoadMore) return;
    const observer = new IntersectionObserver(([entry]) => { if (entry.isIntersecting) void feed.loadMore(); }, { root: end.closest('.list-scroll'), rootMargin: '300px' });
    observer.observe(end);
    return () => observer.disconnect();
  }, [hidden, feed.loading, feed.canLoadMore, feed.messages.length]);

  const bulk = (action: MailAction) => onAct(checked, action);
  const allRead = checked.every((message) => message.isRead);

  return <section className="view list-view" aria-label="Danh sách thư" inert={hidden} data-hidden={hidden || undefined}>
    <header className="list-head">
      <label className="search">
        <Search size={16} aria-hidden="true" />
        <input ref={searchRef} type="search" aria-label="Tìm trong Gmail" placeholder="Tìm trong toàn bộ Gmail" value={search} onChange={(event) => onSearch(event.target.value)} />
      </label>
      <ConfirmButton key={scope.map((account) => account.id).join()} className="tool" disabled={unread === 0} title={unread > 0 ? 'Đánh dấu mọi thư trong hộp đang xem là đã đọc' : 'Không còn thư chưa đọc'} label={<><CheckCheck size={16} />Đọc hết</>} question={`Đánh dấu ${unread.toLocaleString('vi-VN')} thư là đã đọc?`} confirmLabel="Đọc hết" onConfirm={onMarkAllRead} />
      <button className="icon-button" disabled={syncing} aria-label="Cập nhật thư" title={lastSync > 0 ? `Cập nhật thư, lần cuối lúc ${shortTime(lastSync)}` : 'Cập nhật thư'} onClick={onSync}><RefreshCw size={17} className={syncing ? 'spin' : ''} /></button>
    </header>

    {checked.length > 0
      ? <div className="list-tabs bulk" role="toolbar" aria-label="Thao tác với thư đã chọn">
        <button className="icon-button" aria-label="Bỏ chọn" title="Bỏ chọn" onClick={onClearChecked}><X size={17} /></button>
        <span className="bulk-count">{checked.length} thư đã chọn</span>
        <button className="tool" onClick={() => bulk(allRead ? 'markUnread' : 'markRead')}>{allRead ? <Mail size={15} /> : <MailOpen size={15} />}{allRead ? 'Chưa đọc' : 'Đã đọc'}</button>
        <button className="tool" onClick={() => bulk('star')}><Star size={15} />Gắn sao</button>
        <button className="tool" onClick={() => bulk('archive')}><Archive size={15} />Lưu trữ</button>
        <button className="tool" onClick={() => bulk('trash')}><Trash2 size={15} />Xóa</button>
      </div>
      : <div className="list-tabs">
        {search.trim()
          ? <><span className="tabs-search">Kết quả cho “{search.trim()}”</span><button className="text-button" onClick={() => onSearch('')}>Xóa tìm kiếm</button></>
          : <div className="tabs" role="group" aria-label="Mục thư">{(Object.keys(VIEWS) as ViewId[]).map((id) => {
            const count = countOf(id, scope);
            return <button key={id} aria-pressed={view === id} title={count === undefined ? undefined : `${count.toLocaleString('vi-VN')} thư`} onClick={() => onView(id)}>{VIEWS[id].label}{count !== undefined && <span className={`tab-count ${id === 'unread' && count > 0 ? 'tab-unread' : ''}`}>{id === 'unread' && count < 10_000 ? count.toLocaleString('vi-VN') : tabCount(count)}</span>}</button>;
          })}</div>}
      </div>}

    <div className="list-scroll">
      {[...days].map(([day, items]) => <section key={day}>
        <h2 className="day">{day}</h2>
        <ul>{items.map((message) => <MessageRow key={message.id} message={message} account={merged ? byId.get(message.accountId) : undefined} checked={checkedIds.includes(message.id)} onOpen={onOpen} onCheck={onCheck} onAct={onAct} />)}</ul>
      </section>)}
      {feed.failures.length > 0 && <div className="list-note list-error" role="alert">
        <span>{feed.failures.join('. ')}</span>
        <button className="text-button" onClick={feed.retry}>Thử lại</button>
      </div>}
      {feed.loading && <div className="list-note" role="status"><RefreshCw size={14} className="spin" />{feed.messages.length > 0 ? 'Đang tải thư cũ hơn' : 'Đang tải thư'}</div>}
      {feed.messages.length === 0 && !feed.loading && !feed.canLoadMore && feed.failures.length === 0 && <Empty view={view} searching={search.trim() !== ''} syncing={syncing} lastSync={lastSync} onReset={() => { onSearch(''); onView('inbox'); }} />}
      <div ref={endRef} />
    </div>
  </section>;
}

const EMPTY: Record<ViewId, [string, string]> = {
  inbox: ['Hộp thư đến trống', 'Thư mới sẽ tự hiện ở đây.'],
  unread: ['Đã đọc hết', 'Không còn thư chưa đọc.'],
  starred: ['Chưa có thư gắn sao', 'Bấm hình ngôi sao ở một thư để giữ nó ở đây.'],
  sent: ['Chưa gửi thư nào', 'Thư bạn gửi sẽ nằm ở đây.'],
  anywhere: ['Chưa có thư', 'Tài khoản này chưa có thư nào.'],
  trash: ['Thùng rác trống', 'Gmail tự xóa hẳn thư trong thùng rác sau 30 ngày.'],
};

function Empty({ view, searching, syncing, lastSync, onReset }: { view: ViewId; searching: boolean; syncing: boolean; lastSync: number; onReset: () => void }) {
  if (syncing) return <div className="empty"><h2>Đang tải thư</h2><p>Lần đầu kết nối có thể mất vài giây.</p></div>;
  const [title, hint] = searching ? ['Không tìm thấy thư', 'Thử từ khóa ngắn hơn, hoặc cú pháp Gmail như from:lan has:attachment.'] : EMPTY[view];
  return <div className="empty">
    <h2>{title}</h2>
    <p>{hint}{!searching && view === 'unread' && lastSync > 0 && ` Kiểm tra lúc ${shortTime(lastSync)}.`}</p>
    {(searching || view !== 'inbox') && <button className="text-button" onClick={onReset}>Xem hộp thư đến</button>}
  </div>;
}
