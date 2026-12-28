import { useEffect, useMemo, useRef, useState } from 'react';
import { withAction } from '@/actions/mail-actions';
import { getAdapter } from '@/gmail/adapters';
import { errorMessage } from '@/shared/error-message';
import type { Account, GmailMessage, MailAction } from '@/shared/types';
import { initialCursor, mergeCached, nextToLoad, selectMessages, VIEWS, type Cursor, type ViewId } from './feed';
import type { PendingAction } from './use-mailbox';

const PAGE_SIZE = 25;

type Paging = { key: string; cursors: Record<string, Cursor>; hits: Set<string>; loading: boolean };
type Input = { accounts: Account[]; cached: GmailMessage[]; pending: PendingAction[]; accountId: string; view: ViewId; query: string; opened: Set<string> };

/** Ghép thư trong cache với thư cũ và kết quả tìm kiếm lấy trực tiếp từ Gmail khi cần. */
export function useFeed({ accounts, cached, pending, accountId, view, query, opened }: Input) {
  const known = useRef(new Map<string, GmailMessage>()).current;
  const [, refresh] = useState(0);
  const key = [accountId, view, query].join('|');
  const [paging, setPaging] = useState<Paging>({ key, cursors: {}, hits: new Set(), loading: false });
  const current: Paging = paging.key === key ? paging : { key, cursors: {}, hits: new Set(), loading: false };
  const latestKey = useRef(key);
  latestKey.current = key;
  const loadingKey = useRef<string | undefined>(undefined);

  // Chỉ nạp khi cache thật sự đổi, nếu không bản cũ sẽ đè lên thao tác vừa áp dụng ở apply().
  const seenCache = useRef<GmailMessage[] | undefined>(undefined);
  if (seenCache.current !== cached) {
    seenCache.current = cached;
    for (const message of cached) known.set(message.id, mergeCached(message, known.get(message.id)));
  }

  const scope = accounts.filter((account) => (accountId === 'all' || account.id === accountId) && account.status !== 'needs_reauth');
  const cursors = Object.fromEntries(scope.map((account) => [account.id, current.cursors[account.id] ?? initialCursor(account, view, query, cached)]));
  const shown = accounts.filter((account) => accountId === 'all' || account.id === accountId);
  const withPending = (message: GmailMessage) => pending.reduce((result, item) => item.ids.has(message.id) ? withAction(result, item.action) : result, message);
  const visible = useMemo(() => pending.length > 0 ? cached.map(withPending) : cached, [cached, pending]);
  const messages = selectMessages({ accounts: shown, cached: visible, known: pending.length > 0 ? [...known.values()].map(withPending) : known.values(), view, query, hits: current.hits, opened, cursors });

  const update = (change: (paging: Paging) => Partial<Paging>) => {
    if (latestKey.current !== key) return;
    setPaging((previous) => {
      const base = previous.key === key ? previous : { key, cursors: {}, hits: new Set<string>(), loading: false };
      return { ...base, ...change(base) };
    });
  };

  const loadPage = async (account: Account): Promise<void> => {
    const cursor = cursors[account.id];
    let next: Cursor;
    let ids: string[] = [];
    try {
      const adapter = getAdapter(account);
      ids = await adapter.findIds({ query: query || VIEWS[view].query, before: cursor.before, limit: PAGE_SIZE });
      const loaded = await adapter.getMessages(ids.filter((id) => !known.has(id)), 'headers');
      for (const message of loaded) known.set(message.id, message);
      const oldest = Math.min(...ids.map((id) => known.get(id)?.receivedAt ?? Infinity));
      const limit = cursor.before ?? Date.now();
      // Nhiều thư cùng một giây có thể làm mốc đứng yên, phải tự lùi để không tải lặp mãi.
      next = { started: true, done: ids.length < PAGE_SIZE, before: oldest < limit ? oldest : limit - 1_000 };
    } catch (error) {
      next = { ...cursor, failed: `${account.displayName}: ${errorMessage(error)}` };
    }
    update((paging) => ({ cursors: { ...paging.cursors, [account.id]: next }, hits: new Set([...paging.hits, ...ids]) }));
  };

  const canLoadMore = scope.some((account) => !cursors[account.id].done && !cursors[account.id].failed);

  const loadMore = async () => {
    if (loadingKey.current === key || !canLoadMore) return;
    loadingKey.current = key;
    update(() => ({ loading: true }));
    // Quota của Gmail tính riêng từng tài khoản nên không cần chia lượt.
    await Promise.all(nextToLoad(scope, cursors).map(loadPage));
    if (loadingKey.current === key) loadingKey.current = undefined;
    update(() => ({ loading: false }));
  };

  const needsStart = scope.some((account) => !cursors[account.id].started && !cursors[account.id].failed);
  useEffect(() => { if (needsStart) void loadMore(); }, [key, needsStart]);

  return {
    messages,
    loading: current.loading || needsStart,
    canLoadMore,
    loadMore,
    failures: Object.values(cursors).flatMap((cursor) => cursor.failed ?? []),
    retry: () => update((paging) => ({ cursors: Object.fromEntries(Object.entries(paging.cursors).map(([id, cursor]) => [id, { ...cursor, failed: undefined }])) })),
    find: (id: string) => { const message = known.get(id); return message && withPending(message); },
    apply: (ids: string[], action: MailAction) => {
      for (const id of ids) {
        const message = known.get(id);
        if (message) known.set(id, withAction(message, action));
      }
      refresh((count) => count + 1);
    },
    put: (items: GmailMessage[]) => { for (const item of items) known.set(item.id, item); refresh((count) => count + 1); },
  };
}

export type Feed = ReturnType<typeof useFeed>;
