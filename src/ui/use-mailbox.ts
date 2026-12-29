import { useEffect, useMemo, useState } from 'react';
import { sortByPosition } from '@/accounts/account-order';
import { accountService } from '@/accounts/account-service';
import { markAccountRead, requestMailAction, undoAccountRead, UNDO_ACTIONS } from '@/actions/mail-actions';
import { getAdapter } from '@/gmail/adapters';
import { errorMessage } from '@/shared/error-message';
import { loadSnapshot, type Snapshot } from '@/shared/snapshot';
import type { Account, GmailMessage, MailAction } from '@/shared/types';
import { accountRepo, messageRepo } from '@/storage/repositories';
import { requestSync } from '@/sync/request-sync';
import { useLiveQuery } from './use-live-query';

const STALE_AFTER_MS = 60_000;
/** Bình thường IndexedDB trả lời trong vài chục ms. Quá mốc này là đang bị sync giữ, popup dùng bản chụp. */
const SNAPSHOT_AFTER_MS = 150;
const DEMO_ACCOUNTS = [['ca.nhan@example.com', 'Cá nhân'], ['cong.ty@example.com', 'Công ty'], ['du.an@example.com', 'Dự án']];

export type Notice = { text: string; error?: boolean; undo?: () => void };

/** Thao tác đã bấm, hiện ngay trên màn hình trong lúc chờ Gmail. done nghĩa là Gmail đã xong, chỉ còn chờ cache đổi theo. */
export type PendingAction = { ids: Set<string>; action: MailAction; done: boolean };

export const needsAttention = (account: Account) => account.status === 'needs_reauth' || account.status === 'error';

/** onApplied nhận ID các thư vừa đổi thành công, để cập nhật cả những thư nằm ngoài cache. */
export function useMailbox(onApplied: (ids: string[], action: MailAction) => void) {
  const liveAccounts = useLiveQuery(() => accountRepo.list(), []);
  const liveMessages = useLiveQuery(() => messageRepo.list(), []);
  const [syncing, setSyncing] = useState(false);
  const [notice, setNotice] = useState<Notice>();
  const [pending, setPending] = useState<PendingAction[]>([]);
  const [snapshot, setSnapshot] = useState<Snapshot>();
  /** Thứ tự vừa kéo, dùng ngay trong lúc chờ ghi xuống. */
  const [order, setOrder] = useState<string[]>();
  const stored = liveAccounts ?? snapshot?.accounts;
  const accounts = useMemo(() => {
    if (!stored || !order) return stored ?? [];
    return sortByPosition(stored.map((account) => ({ ...account, position: order.includes(account.id) ? order.indexOf(account.id) : undefined })));
  }, [stored, order]);
  const messages = liveMessages ?? snapshot?.messages ?? [];
  const live = liveAccounts !== undefined && liveMessages !== undefined;
  const loaded = live || snapshot !== undefined;

  useEffect(() => {
    if (live) return;
    const timer = setTimeout(() => void loadSnapshot().then(setSnapshot), SNAPSHOT_AFTER_MS);
    return () => clearTimeout(timer);
  }, [live]);

  const sync = async (targets: Account[] = accounts) => {
    if (targets.length === 0) return;
    setSyncing(true);
    try {
      const failed = (await requestSync(targets)).filter((result) => !result.ok);
      // Lỗi từng tài khoản đã hiện ngay ở tài khoản đó, chỉ báo thêm khi người dùng bấm cập nhật một tài khoản.
      if (failed.length > 0 && targets.length === 1) setNotice({ error: true, text: failed[0].error ?? 'Chưa cập nhật được thư' });
    } catch (error) {
      setNotice({ error: true, text: errorMessage(error) });
    } finally {
      setSyncing(false);
    }
  };

  useEffect(() => {
    if (!loaded) return;
    const stale = accounts.filter((account) => account.provider === 'google' && account.status !== 'needs_reauth' && Date.now() - (account.lastSyncedAt ?? 0) > STALE_AFTER_MS);
    void sync(stale);
  }, [loaded]);

  useEffect(() => setPending((current) => current.some((item) => item.done) ? current.filter((item) => !item.done) : current), [liveMessages]);

  /** Trả về true khi mọi thư đều xử lý xong. Lỗi của một tài khoản không chặn tài khoản khác. */
  const act = async (targets: GmailMessage[], action: MailAction): Promise<boolean> => {
    const done: GmailMessage[] = [];
    const failures: string[] = [];
    const entry: PendingAction = { ids: new Set(targets.map((message) => message.id)), action, done: false };
    // Hoàn tác thì phải chờ thư quay lại cache mới hiện được.
    if (action !== 'unarchive' && action !== 'untrash') setPending((current) => [...current, entry]);
    await Promise.all(accounts.map(async (account) => {
      const own = targets.filter((message) => message.accountId === account.id);
      if (own.length === 0) return;
      try {
        await requestMailAction(account, own, action);
        done.push(...own);
      } catch (error) {
        failures.push(`${account.displayName}: ${errorMessage(error)}`);
      }
    }));
    const doneIds = done.map((message) => message.id);
    onApplied(doneIds, action);
    setPending((current) => current.map((item) => item === entry ? { ...entry, ids: new Set(doneIds), done: true } : item));
    const undoAction = UNDO_ACTIONS[action];
    if (failures.length > 0) setNotice({ error: true, text: failures.join('. ') });
    else if (undoAction && done.length > 0) {
      setNotice({
        text: action === 'archive' ? `Đã lưu trữ ${done.length} thư` : `Đã chuyển ${done.length} thư vào thùng rác`,
        undo: () => { setNotice(undefined); void act(done, undoAction); },
      });
    }
    return failures.length === 0;
  };

  const markAllRead = async (targets: Account[]) => {
    const changed: { account: Account; ids: string[] }[] = [];
    try {
      for (const account of targets.filter((item) => item.unreadCount > 0)) {
        const ids = await markAccountRead(getAdapter(account), account.id);
        changed.push({ account, ids });
        onApplied(ids, 'markRead');
      }
    } catch (error) {
      setNotice({ error: true, text: errorMessage(error) });
      return;
    }
    const total = changed.reduce((sum, item) => sum + item.ids.length, 0);
    const undo = async () => {
      setNotice(undefined);
      try {
        for (const { account, ids } of changed) {
          await undoAccountRead(getAdapter(account), account.id, ids);
          onApplied(ids, 'markUnread');
        }
      } catch (error) {
        setNotice({ error: true, text: errorMessage(error) });
      }
    };
    setNotice({ text: `Đã đánh dấu ${total.toLocaleString('vi-VN')} thư là đã đọc`, undo: () => void undo() });
  };

  const reorder = async (ids: string[]) => {
    setOrder(ids);
    try {
      await accountService.reorderAccounts(ids);
    } catch (error) {
      setOrder(undefined);
      setNotice({ error: true, text: errorMessage(error) });
    }
  };

  const addDemo = async () => {
    const added: Account[] = [];
    for (const [email, displayName] of DEMO_ACCOUNTS) {
      const account = await accountService.addMockAccount(email);
      await accountService.updateAccount(account.id, { displayName, color: account.color });
      added.push(account);
    }
    await sync(added);
  };

  return { accounts, messages, pending, loaded, syncing, notice, setNotice, sync, act, markAllRead, reorder, addDemo };
}
