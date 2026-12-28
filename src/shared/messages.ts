import type { GmailMessage, MailAction, OutgoingMail } from './types';

/** Việc giao cho service worker, vì popup có thể đóng giữa chừng. */
export type WorkerRequest =
  | { type: 'sync-now'; accountIds: string[] }
  | { type: 'connect'; email?: string }
  | { type: 'send-mail'; accountId: string; mail: OutgoingMail }
  | { type: 'mail-action'; accountId: string; messages: GmailMessage[]; action: MailAction };

export type SyncSummary = { accountId: string; ok: boolean; error?: string };
export type SendResult = { ok: boolean; error?: string };

export const inExtension = () => Boolean(globalThis.chrome?.runtime?.id);
export const askWorker = <T>(request: WorkerRequest) => chrome.runtime.sendMessage<WorkerRequest, T>(request);
