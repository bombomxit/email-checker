import { runConnect } from '@/accounts/connect-flow';
import { applyMailAction } from '@/actions/mail-actions';
import { sendMail } from '@/actions/send-mail';
import { getAdapter } from '@/gmail/adapters';
import { renewExpiringToken } from '@/gmail/google-auth';
import { isQuietHours, loadNotificationSettings } from '@/notifications/notification-settings';
import { SYNC_ALARM_NAME, SYNC_INTERVAL_MINUTES } from '@/shared/constants';
import { errorMessage } from '@/shared/error-message';
import { senderName } from '@/shared/format';
import { withLock } from '@/shared/lock';
import type { SendResult, SyncSummary, WorkerRequest } from '@/shared/messages';
import { clearDraft, draftKeyOf, loadDraft, saveDraft, saveLastView } from '@/shared/popup-state';
import { saveSnapshot } from '@/shared/snapshot';
import type { Account, GmailMessage } from '@/shared/types';
import { accountRepo } from '@/storage/repositories';
import { accountLock, fillContent, syncAccounts } from '@/sync/sync-service';

const MAX_SINGLE_NOTIFICATIONS = 3;
const NOTIFICATION_PREFIX = 'gmail|';
const OPEN_POPUP_ATTEMPTS = 4;

const startSyncAlarm = () => chrome.alarms.create(SYNC_ALARM_NAME, { periodInMinutes: SYNC_INTERVAL_MINUTES });

/** Chỉ tạo alarm khi thiếu, vì tạo lại mỗi lần worker thức dậy sẽ reset đồng hồ. */
export async function ensureSyncAlarm(): Promise<void> {
  const alarm = await chrome.alarms.get(SYNC_ALARM_NAME);
  if (alarm?.periodInMinutes !== SYNC_INTERVAL_MINUTES) await startSyncAlarm();
}

export async function syncAndNotify(accounts: Account[]): Promise<SyncSummary[]> {
  const results = await syncAccounts(accounts);
  await saveSnapshot();
  for (const result of results) {
    const account = accounts.find((item) => item.id === result.accountId);
    if (account && result.newMessages.length > 0) await notifyNewMail(account, result.newMessages);
  }
  return results.map(({ accountId, ok, error }) => ({ accountId, ok, error }));
}

const notify = (id: string, options: { title: string; message: string; contextMessage?: string; silent?: boolean }) =>
  chrome.notifications.create(`${NOTIFICATION_PREFIX}${id}`, { type: 'basic', iconUrl: chrome.runtime.getURL('icons/icon128.png'), ...options });

export async function notifyNewMail(account: Account, messages: GmailMessage[]): Promise<void> {
  const settings = await loadNotificationSettings();
  if (!settings.enabled || isQuietHours(settings)) return;
  if (settings.enabledAccountIds.length > 0 && !settings.enabledAccountIds.includes(account.id)) return;
  const common = { contextMessage: account.email, silent: !settings.soundEnabled };
  if (settings.groupingEnabled && messages.length > MAX_SINGLE_NOTIFICATIONS) {
    await notify(`${account.id}|`, { ...common, title: `${messages.length} thư mới`, message: messages.slice(0, 3).map((message) => message.subject).join('\n') });
    return;
  }
  for (const message of messages) await notify(`${account.id}|${message.id}`, { ...common, title: senderName(message.from), message: message.subject });
}

const popupIsOpen = async () => (await chrome.runtime.getContexts({ contextTypes: ['POPUP' as chrome.runtime.ContextType] })).length > 0;

const lastWindowId = () => chrome.windows.getLastFocused({ windowTypes: ['normal'] }).then((window) => window.id, () => undefined);

/** Chrome chỉ mở được popup trên cửa sổ đang focus, mà cửa sổ Google vừa đóng thì focus về chậm một nhịp. */
async function openPopup(windowId?: number): Promise<boolean> {
  for (let attempt = 0; attempt < OPEN_POPUP_ATTEMPTS; attempt++) {
    if (await popupIsOpen()) return true;
    try {
      if (windowId !== undefined) await chrome.windows.update(windowId, { focused: true });
      await chrome.action.openPopup(windowId === undefined ? undefined : { windowId });
      return true;
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 250));
    }
  }
  return false;
}

async function connect(email?: string): Promise<void> {
  const windowId = await lastWindowId();
  const result = await runConnect(email, (account) => syncAndNotify([account]));
  if (await openPopup(windowId)) return;
  await notify('', result.phase === 'done'
    ? { title: 'Đã thêm hộp thư', message: 'Bấm icon InboxPilot để xem thư.' }
    : { title: 'Chưa thêm được hộp thư', message: 'Bấm icon InboxPilot để xem cách xử lý.' });
}

async function send(accountId: string, mail: Extract<WorkerRequest, { type: 'send-mail' }>['mail']): Promise<SendResult> {
  const account = await accountRepo.get(accountId);
  const result = account ? await sendMail(account, mail) : { ok: false, error: 'Tài khoản gửi không còn trong InboxPilot' };
  const draftKey = draftKeyOf(mail);
  if (result.ok) {
    await clearDraft(draftKey);
    return result;
  }
  const draft = await loadDraft(draftKey);
  if (draft) await saveDraft({ ...draft, sendingAt: undefined });
  if (!await popupIsOpen()) await notify('', { title: 'Chưa gửi được thư', message: `${result.error ?? ''}. Thư nháp vẫn còn trong InboxPilot.` });
  return result;
}

/** Dùng chung khóa với sync, nếu không một lượt sync đang dở sẽ ghi trạng thái cũ đè lên thao tác. */
async function runMailAction({ accountId, messages, action }: Extract<WorkerRequest, { type: 'mail-action' }>): Promise<SendResult> {
  const account = await accountRepo.get(accountId);
  if (!account) return { ok: false, error: 'Hộp thư không còn trong InboxPilot' };
  try {
    await withLock(accountLock(accountId), () => applyMailAction(getAdapter(account), messages, action));
    await saveSnapshot();
    return { ok: true };
  } catch (error) {
    return { ok: false, error: errorMessage(error) };
  }
}

async function openNotification(notificationId: string): Promise<void> {
  if (!notificationId.startsWith(NOTIFICATION_PREFIX)) return;
  const [, accountId, messageId] = notificationId.split('|');
  await chrome.notifications.clear(notificationId);
  if (accountId) await saveLastView(accountId, messageId ? { name: 'read', id: messageId, accountId } : { name: 'list' });
  // Popup không mở được thì mở cùng giao diện đó trong tab.
  if (!await openPopup(await lastWindowId())) await chrome.tabs.create({ url: chrome.runtime.getURL('popup.html') });
}

const googleAccounts = async () => (await accountRepo.list()).filter((account) => account.provider === 'google');

/** Tài khoản cần đăng nhập lại phải chờ người dùng nên lịch nền bỏ qua. */
const scheduledOnly = (accounts: Account[]) => accounts.filter((account) => account.status !== 'needs_reauth');

let scheduledSync: Promise<void> | undefined;

/** Bỏ qua alarm mới khi lượt nền trước vẫn đang chạy. */
export function runScheduledSync(): Promise<void> {
  if (scheduledSync) return scheduledSync;
  const run = async () => {
    const accounts = scheduledOnly(await googleAccounts());
    const synced = new Set((await syncAndNotify(accounts)).filter((result) => result.ok).map((result) => result.accountId));
    // Chuẩn bị sẵn token và nội dung thư để lúc người dùng bấm không phải chờ. Lỗi thì để lượt sau.
    await Promise.all(accounts.filter((account) => synced.has(account.id)).map(async (account) => {
      await renewExpiringToken(account.id, account.email).catch(() => undefined);
      await fillContent(account.id, getAdapter(account)).catch(() => undefined);
    }));
  };
  scheduledSync = run().finally(() => { scheduledSync = undefined; });
  return scheduledSync;
}

/**
 * Kiểm tra đủ mọi hộp rồi thì lượt nền kế tiếp đếm lại từ đầu, tính từ lúc xong.
 * Đặt lại cả lúc bắt đầu để lượt nền không chạy chồng lên giữa chừng.
 */
export async function syncNow(accountIds: string[]): Promise<SyncSummary[]> {
  const accounts = await googleAccounts();
  const coversAll = scheduledOnly(accounts).every((account) => accountIds.includes(account.id));
  if (coversAll) await startSyncAlarm();
  const results = await syncAndNotify(accounts.filter((account) => accountIds.includes(account.id)));
  if (coversAll) await startSyncAlarm();
  return results;
}

function handle(request: WorkerRequest): Promise<unknown> {
  if (request.type === 'connect') return connect(request.email);
  if (request.type === 'send-mail') return send(request.accountId, request.mail);
  if (request.type === 'mail-action') return runMailAction(request);
  return syncNow(request.accountIds);
}

if (globalThis.chrome?.alarms?.onAlarm) {
  chrome.alarms.onAlarm.addListener((alarm) => {
    if (alarm.name !== SYNC_ALARM_NAME) return;
    void runScheduledSync().catch(() => undefined);
  });
  chrome.runtime.onMessage.addListener((request: WorkerRequest, sender, sendResponse) => {
    if (sender.id !== chrome.runtime.id) return false;
    handle(request).then(sendResponse, () => sendResponse(undefined));
    return true;
  });
  chrome.notifications.onClicked.addListener((id) => void openNotification(id));
  void ensureSyncAlarm();
}
