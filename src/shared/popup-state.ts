import type { OutgoingMail } from './types';
import { kvGet, kvRemove, kvSet } from './kv';

/** Popup đóng ngay khi mất focus, nên mọi thứ đang dở phải lưu ngoài React. */
export type Screen = { name: 'list' | 'settings' | 'add' } | { name: 'read'; id: string; accountId: string } | { name: 'compose'; draftKey: string };
export type LastView = { accountId: string; screen: Screen; at: number };
export type Draft = OutgoingMail & {
  accountId: string;
  /** Phần trích thư gốc, nối vào cuối khi gửi. */
  quote?: string;
  sendingAt?: number;
};

const VIEW_KEY = 'lastView';
const RESUME_WITHIN_MS = 5 * 60_000;

export const saveLastView = (accountId: string, screen: Screen) => kvSet('session', VIEW_KEY, { accountId, screen, at: Date.now() } satisfies LastView);

export async function loadLastView(): Promise<LastView | undefined> {
  const view = await kvGet<LastView>('session', VIEW_KEY);
  return view && Date.now() - view.at < RESUME_WITHIN_MS ? view : undefined;
}

/** Mỗi cuộc trò chuyện giữ một thư nháp trả lời, thư mới giữ một nháp riêng, nên nháp không đè lên nhau. */
export const NEW_DRAFT_KEY = 'draft:new';
export const draftKeyOf = (mail: { threadId?: string }) => mail.threadId ? `draft:${mail.threadId}` : NEW_DRAFT_KEY;

export const loadDraft = (key: string) => kvGet<Draft>('local', key);
export const saveDraft = (draft: Draft) => kvSet('local', draftKeyOf(draft), draft);
export const clearDraft = (key: string) => kvRemove('local', key);
