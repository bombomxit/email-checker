import { useEffect, useRef, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { cacheContent } from '@/actions/mail-actions';
import { replyDraft } from '@/actions/reply';
import { requestSend } from '@/actions/send-mail';
import { draftKeyOf, loadDraft, loadLastView, NEW_DRAFT_KEY, saveDraft, saveLastView, type Draft, type Screen } from '@/shared/popup-state';
import type { Account, GmailMessage, MailAction } from '@/shared/types';
import { AccountRail } from '@/ui/components/AccountRail';
import { AddAccountView } from '@/ui/components/AddAccountView';
import { ComposeView } from '@/ui/components/ComposeView';
import { ListView } from '@/ui/components/ListView';
import { ReadView } from '@/ui/components/ReadView';
import { SettingsView } from '@/ui/components/SettingsView';
import { Toast } from '@/ui/components/Toast';
import { newestFirst, type ViewId } from '@/ui/feed';
import { useConnect } from '@/ui/use-connect';
import { useDraft } from '@/ui/use-draft';
import { useFeed, type Feed } from '@/ui/use-feed';
import { useLatest } from '@/ui/use-latest';
import { useMailbox } from '@/ui/use-mailbox';

const SEARCH_DELAY_MS = 400;
/** Còn chừng này thư phía sau thì tải trước trang kế, để nút thư sau không phải chờ. */
const PRELOAD_BEFORE_END = 3;
const LIST: Screen = { name: 'list' };

export function App() {
  const [accountId, setAccountId] = useState('all');
  const [view, setView] = useState<ViewId>('unread');
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const [screen, setScreen] = useState<Screen>(LIST);
  const [restored, setRestored] = useState(false);
  const [checkedIds, setCheckedIds] = useState<string[]>([]);
  const [opened, setOpened] = useState<Set<string>>(new Set());
  const [hasDraft, setHasDraft] = useState(false);
  const composeFrom = useRef<Screen>(LIST);
  const searchRef = useRef<HTMLInputElement>(null);
  const feedRef = useRef<Feed>(undefined);

  const mailbox = useMailbox((ids, action) => feedRef.current?.apply(ids, action));
  const { accounts, loaded, syncing, notice, setNotice } = mailbox;
  const feed = useFeed({ accounts, cached: mailbox.messages, pending: mailbox.pending, accountId, view, query, opened });
  feedRef.current = feed;
  const connect = useConnect();

  const showError = (text: string) => setNotice({ error: true, text });
  const accountOf = (id: string) => accounts.find((account) => account.id === id);
  const scope = accountOf(accountId) ? accounts.filter((account) => account.id === accountId) : accounts;

  // Mở lại đúng chỗ đang dở. Luồng đăng nhập được ưu tiên vì service worker vừa mở popup để báo kết quả.
  useEffect(() => {
    if (!loaded || restored || connect.state === null) return;
    void loadLastView().then((last) => {
      if (last && (last.accountId === 'all' || accountOf(last.accountId))) setAccountId(last.accountId);
      if (connect.state) setScreen({ name: 'add' });
      else if (last && last.screen.name !== 'add' && (last.screen.name !== 'read' || accountOf(last.screen.accountId))) setScreen(last.screen);
      setRestored(true);
    });
  }, [loaded, connect.state === null]);

  // Hộp thư đầu tiên vừa thêm xong thì vẫn ở lại để đặt tên và chọn màu, không nhảy thẳng vào danh sách.
  useEffect(() => { if (connect.state?.phase === 'waiting') setScreen({ name: 'add' }); }, [connect.state?.phase]);
  useEffect(() => { if (restored) void saveLastView(accountId, screen); }, [restored, accountId, screen]);
  useEffect(() => { void loadDraft(NEW_DRAFT_KEY).then((draft) => setHasDraft(Boolean(draft && (draft.to || draft.cc || draft.subject || draft.body)))); }, [screen]);
  useEffect(() => { if (loaded && accountId !== 'all' && !accountOf(accountId)) setAccountId('all'); }, [accounts]);

  const pendingSearch = search.trim() !== query;
  useEffect(() => {
    if (!pendingSearch) return;
    const timer = setTimeout(() => setQuery(search.trim()), search.trim() ? SEARCH_DELAY_MS : 0);
    return () => clearTimeout(timer);
  }, [search]);

  const showList = () => { setOpened(new Set()); setScreen(LIST); };
  const resetList = () => { setCheckedIds([]); showList(); };
  const selectAccount = (id: string) => { setAccountId(id); resetList(); };
  const selectView = (id: ViewId) => { setView(id); resetList(); };
  const back = () => {
    if (screen.name === 'compose') setScreen(composeFrom.current);
    else {
      const id = screen.name === 'read' ? screen.id : undefined;
      showList();
      if (id) requestAnimationFrame(() => rowButton(id)?.focus());
    }
  };

  const open = useLatest((message: GmailMessage) => {
    setOpened((current) => new Set(current).add(message.id));
    setScreen({ name: 'read', id: message.id, accountId: message.accountId });
  });

  const reading = screen.name === 'read' ? feed.find(screen.id) : undefined;
  const position = reading ? feed.messages.filter((message) => newestFirst(message, reading) < 0).length : -1;
  const previous = reading ? feed.messages[position - 1] : undefined;
  const next = reading ? feed.messages.slice(position).find((message) => message.id !== reading.id) : undefined;
  useEffect(() => {
    if (reading && !feed.loading && feed.canLoadMore && position >= feed.messages.length - PRELOAD_BEFORE_END) void feed.loadMore();
  }, [reading?.id, feed.loading, feed.canLoadMore, position, feed.messages.length]);

  const act = useLatest((targets: GmailMessage[], action: MailAction) => {
    const ids = new Set(targets.map((message) => message.id));
    const leaves = action === 'archive' || action === 'trash' || action === 'untrash';
    const isReading = screen.name === 'read' && ids.has(screen.id);
    const focusedId = focusedRowId();
    const order = feed.messages;
    const after = focusedId && ids.has(focusedId) ? order.slice(order.findIndex((message) => message.id === focusedId)).find((message) => !ids.has(message.id)) : undefined;
    // Bỏ chọn sau cùng, để thao tác lỗi thì thư vẫn đang được chọn.
    void mailbox.act(targets, action).then((ok) => { if (ok) setCheckedIds((current) => current.filter((id) => !ids.has(id))); });
    if (!leaves) return;
    if (isReading) {
      const target = next ?? previous;
      if (target) open(target);
      else showList();
    } else if (after) requestAnimationFrame(() => rowButton(after.id)?.focus());
  });

  const toggleCheck = useLatest((id: string) => setCheckedIds((current) => current.includes(id) ? current.filter((item) => item !== id) : [...current, id]));

  const compose = async (draft: Draft) => {
    const draftKey = draftKeyOf(draft);
    if (!await loadDraft(draftKey)) await saveDraft(draft);
    composeFrom.current = screen.name === 'read' ? screen : LIST;
    setScreen({ name: 'compose', draftKey });
  };
  const composeNew = () => {
    const from = accountOf(accountId) ?? accounts.find((account) => account.provider === 'google') ?? accounts[0];
    if (from) void compose({ accountId: from.id, to: '', cc: '', subject: '', body: '' });
  };
  const reply = (message: GmailMessage, all: boolean) => {
    const account = accountOf(message.accountId);
    if (account) void compose(replyDraft(message, account, all));
  };

  const addAccount = (email?: string) => {
    setScreen({ name: 'add' });
    if (email) void connect.start(email);
    else if (connect.state?.phase !== 'waiting' && connect.state?.phase !== 'syncing') void connect.reset();
  };

  const onKey = useLatest((event: KeyboardEvent) => {
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    const target = event.target instanceof HTMLElement ? event.target : document.body;
    if (event.key === 'Escape') {
      // Không chặn thì Esc đóng luôn popup, đúng ý khi đang ở danh sách và không còn gì để lùi.
      if (search && screen.name === 'list') setSearch('');
      else if (checkedIds.length > 0 && screen.name === 'list') setCheckedIds([]);
      else if (screen.name !== 'list' && accounts.length > 0) back();
      else return;
      event.preventDefault();
      return;
    }
    if (target.matches('input:not([type=checkbox]), textarea, select')) return;
    const inList = screen.name === 'list';
    if (!inList && screen.name !== 'read') return;
    const focused = inList ? feed.find(focusedRowId() ?? '') : reading;
    const checked = inList ? feed.messages.filter((message) => checkedIds.includes(message.id)) : [];
    const targets = checked.length > 0 ? checked : focused ? [focused] : [];
    const apply = (action: MailAction) => { if (targets.length > 0) act(targets, action); };
    const move = (step: 1 | -1) => {
      if (!inList) { const message = step === 1 ? next : previous; if (message) open(message); return; }
      const rows = [...document.querySelectorAll<HTMLElement>('.row-open')];
      const index = rows.findIndex((row) => row === document.activeElement);
      rows[index === -1 ? 0 : index + step]?.focus();
    };
    const commands: Record<string, () => void> = {
      j: () => move(1),
      k: () => move(-1),
      e: () => apply('archive'),
      '#': () => apply('trash'),
      u: () => { apply(targets.some((message) => !message.isRead) ? 'markRead' : 'markUnread'); if (!inList) back(); },
      s: () => apply(targets.some((message) => !message.isStarred) ? 'star' : 'unstar'),
      c: composeNew,
      '/': () => { if (!inList) showList(); requestAnimationFrame(() => searchRef.current?.focus()); },
      ...(inList ? { x: () => { if (focused) toggleCheck(focused.id); } } : { r: () => { if (reading?.attachments) reply(reading, false); }, a: () => { if (reading?.attachments) reply(reading, true); } }),
    };
    const command = commands[event.key.toLowerCase()];
    if (!command) return;
    event.preventDefault();
    command();
  });
  useEffect(() => {
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const toast = <Toast notice={notice} onClose={() => setNotice(undefined)} />;
  if (!loaded || !restored) return <div className="app app-loading" aria-busy="true"><p role="status"><RefreshCw size={14} className="spin" />Đang mở hộp thư</p></div>;
  if (accounts.length === 0) {
    return <div className="app app-first"><AddAccountView connect={connect} accounts={accounts} onOpen={(account) => selectAccount(account.id)} onDemo={() => void mailbox.addDemo()} />{toast}</div>;
  }

  const readingAccount = screen.name === 'read' ? accountOf(screen.accountId) : undefined;
  return <div className="app">
    <AccountRail accounts={accounts} selected={accountId} hasDraft={hasDraft} onSelect={selectAccount} onCompose={composeNew} onAdd={() => addAccount()} onSettings={() => setScreen({ name: 'settings' })} onReconnect={(account) => addAccount(account.email)} onRetry={(account) => void mailbox.sync([account])} onReorder={(ids) => void mailbox.reorder(ids)} onError={showError} />
    <main className="content">
      <ListView
        feed={{ ...feed, loading: feed.loading || pendingSearch }}
        accounts={accounts} scope={scope} view={view} search={search} syncing={syncing} checkedIds={checkedIds} searchRef={searchRef} hidden={screen.name !== 'list'}
        onView={selectView} onSearch={(text) => { setSearch(text); setCheckedIds([]); }} onSync={() => void mailbox.sync()} onMarkAllRead={() => void mailbox.markAllRead(scope)}
        onOpen={open} onCheck={toggleCheck} onClearChecked={() => setCheckedIds([])} onAct={act}
      />
      {screen.name === 'read' && readingAccount && <ReadView id={screen.id} account={readingAccount} message={reading} previous={previous} next={next} onLoaded={(messages) => { feed.put(messages); void cacheContent(messages); }} onOpen={open} onAct={act} onReply={reply} onBack={back} onError={showError} />}
      {screen.name === 'compose' && <Compose key={screen.draftKey} draftKey={screen.draftKey} accounts={accounts} onBack={back} onDone={(sent) => { if (sent) { setNotice({ text: 'Đã gửi thư' }); void mailbox.sync(scope); } back(); }} />}
      {screen.name === 'add' && <AddAccountView connect={connect} accounts={accounts} onBack={back} onOpen={(account) => selectAccount(account.id)} />}
      {screen.name === 'settings' && <SettingsView accounts={accounts} onBack={back} onAdd={() => addAccount()} onReconnect={(account) => addAccount(account.email)} onCleared={() => setScreen(LIST)} onError={showError} />}
    </main>
    {toast}
  </div>;
}

function Compose({ draftKey, accounts, onBack, onDone }: { draftKey: string; accounts: Account[]; onBack: () => void; onDone: (sent: boolean) => void }) {
  const { draft, update, discard } = useDraft(draftKey);
  const [error, setError] = useState<string>();
  const wasSending = useRef(false);
  if (draft) wasSending.current = draft.sendingAt !== undefined;

  // Nháp biến mất nghĩa là đã gửi xong hoặc vừa bỏ, kể cả khi service worker là bên gửi.
  useEffect(() => { if (draft === undefined) onDone(wasSending.current); }, [draft === undefined]);
  if (!draft) return null;

  const account = accounts.find((item) => item.id === draft.accountId) ?? (draft.threadId ? undefined : accounts[0]);
  const send = async () => {
    if (!account) return setError('Hộp thư dùng để trả lời không còn trong InboxPilot');
    setError(undefined);
    const { quote, sendingAt: _, accountId: __, ...mail } = draft;
    await update({ ...draft, accountId: account.id, sendingAt: Date.now() });
    const result = await requestSend(account, { ...mail, body: quote ? `${mail.body}\n\n${quote}` : mail.body });
    if (result?.ok) return discard();
    setError(result?.error ?? 'Chưa gửi được thư, hãy thử lại');
    await update({ ...draft, sendingAt: undefined });
  };
  return <ComposeView draft={account ? { ...draft, accountId: account.id } : draft} accounts={accounts} error={error} onChange={(next) => { setError(undefined); void update(next); }} onSend={() => void send()} onDiscard={() => { wasSending.current = false; void discard(); }} onBack={onBack} />;
}

const rowButton = (id: string) => document.querySelector<HTMLElement>(`[data-id="${CSS.escape(id)}"] .row-open`);
const focusedRowId = () => document.activeElement?.closest<HTMLElement>('.row')?.dataset.id;
