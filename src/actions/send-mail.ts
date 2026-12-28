import { getAdapter } from '@/gmail/adapters';
import { errorMessage } from '@/shared/error-message';
import { askWorker, inExtension, type SendResult } from '@/shared/messages';
import type { Account, OutgoingMail } from '@/shared/types';

export async function sendMail(account: Account, mail: OutgoingMail): Promise<SendResult> {
  try {
    await getAdapter(account).send(mail);
    return { ok: true };
  } catch (error) {
    return { ok: false, error: errorMessage(error) };
  }
}

/** Gửi qua service worker để đóng popup giữa chừng không làm đứt lệnh gửi. */
export const requestSend = (account: Account, mail: OutgoingMail): Promise<SendResult> =>
  account.provider === 'google' && inExtension() ? askWorker<SendResult>({ type: 'send-mail', accountId: account.id, mail }) : sendMail(account, mail);
