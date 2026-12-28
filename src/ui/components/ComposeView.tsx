import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Send } from 'lucide-react';
import { invalidAddresses, splitAddresses } from '@/shared/address';
import type { Draft } from '@/shared/popup-state';
import type { Account } from '@/shared/types';
import { ConfirmButton } from './ConfirmButton';

/** Quá thời gian này mà chưa có kết quả thì coi như lần gửi trước bị ngắt. */
const SENDING_TIMEOUT_MS = 60_000;

type Props = { draft: Draft; accounts: Account[]; error?: string; onChange: (draft: Draft) => void; onSend: (draft: Draft) => void; onDiscard: () => void; onBack: () => void };

export function ComposeView({ draft, accounts, error, onChange, onSend, onDiscard, onBack }: Props) {
  const [problem, setProblem] = useState<{ field: 'to' | 'cc' | 'body'; text: string }>();
  const [showCc, setShowCc] = useState(draft.cc !== '');
  const [, tick] = useState(0);
  const formRef = useRef<HTMLFormElement>(null);
  const isReply = Boolean(draft.threadId);
  const sending = draft.sendingAt !== undefined && Date.now() - draft.sendingAt < SENDING_TIMEOUT_MS;
  const interrupted = draft.sendingAt !== undefined && !sending;

  const focus = (name: string) => formRef.current?.querySelector<HTMLElement>(`[name="${name}"]`)?.focus();
  useEffect(() => focus(draft.to ? 'body' : 'to'), []);
  useEffect(() => {
    if (!sending) return;
    const timer = setTimeout(() => tick((count) => count + 1), SENDING_TIMEOUT_MS);
    return () => clearTimeout(timer);
  }, [sending]);

  const set = (changes: Partial<Draft>) => { setProblem(undefined); onChange({ ...draft, ...changes, sendingAt: undefined }); };

  const send = () => {
    if (sending) return;
    const fail = (field: 'to' | 'cc' | 'body', text: string) => { setProblem({ field, text }); focus(field); };
    const [badTo] = invalidAddresses(draft.to);
    const [badCc] = invalidAddresses(draft.cc);
    if (splitAddresses(draft.to).length === 0) return fail('to', 'Nhập ít nhất một người nhận');
    if (badTo) return fail('to', `Địa chỉ “${badTo}” chưa đúng`);
    if (badCc) { setShowCc(true); return fail('cc', `Địa chỉ “${badCc}” chưa đúng`); }
    if (!draft.body.trim()) return fail('body', 'Thư chưa có nội dung');
    onSend(draft);
  };

  const describe = (field: 'to' | 'cc' | 'body') => problem?.field === field ? { 'aria-invalid': true, 'aria-describedby': 'compose-problem' } : {};

  return <form ref={formRef} className="view compose-view" aria-label={isReply ? 'Trả lời thư' : 'Soạn thư'} onSubmit={(event) => { event.preventDefault(); send(); }} onKeyDown={(event) => { if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) { event.preventDefault(); send(); } }}>
    <div className="toolbar">
      <button type="button" className="icon-button" aria-label="Quay lại, giữ nháp" title="Quay lại, nháp được giữ nguyên (Esc)" onClick={onBack}><ArrowLeft size={18} /></button>
      <h1>{isReply ? 'Trả lời' : 'Thư mới'}</h1>
    </div>
    <fieldset disabled={sending}>
      <label className="field"><span>Từ</span>
        <select name="from" value={draft.accountId} disabled={isReply} onChange={(event) => set({ accountId: event.target.value })}>{accounts.map((account) => <option key={account.id} value={account.id}>{account.email}</option>)}</select>
      </label>
      <div className="field"><label htmlFor="compose-to">Tới</label>
        <input id="compose-to" name="to" autoComplete="off" spellCheck={false} value={draft.to} {...describe('to')} onChange={(event) => set({ to: event.target.value })} />
        {!showCc && <button type="button" className="text-button" onClick={() => setShowCc(true)}>Cc</button>}
      </div>
      {showCc && <label className="field"><span>Cc</span><input name="cc" autoComplete="off" spellCheck={false} value={draft.cc} {...describe('cc')} onChange={(event) => set({ cc: event.target.value })} /></label>}
      <label className="field"><span>Tiêu đề</span><input name="subject" autoComplete="off" value={draft.subject} onChange={(event) => set({ subject: event.target.value })} /></label>
      <div className="compose-body">
        <textarea name="body" aria-label="Nội dung thư" placeholder="Viết thư ở đây" value={draft.body} {...describe('body')} onChange={(event) => set({ body: event.target.value })} />
        {draft.quote !== undefined && <details className="quote"><summary>Kèm thư gốc phía dưới</summary><pre>{draft.quote}</pre><button type="button" className="text-button" onClick={() => set({ quote: undefined })}>Bỏ thư gốc</button></details>}
      </div>
    </fieldset>
    <footer className="reply-bar">
      <button type="submit" className="button button-primary" disabled={sending} title="Gửi (⌘ Enter)"><Send size={15} />{sending ? 'Đang gửi' : 'Gửi thư'}</button>
      <span className="reply-note" id="compose-problem" role={problem || error || interrupted ? 'alert' : undefined} data-error={Boolean(problem || error || interrupted) || undefined}>
        {problem?.text ?? error ?? (interrupted ? 'Lần gửi trước bị ngắt. Xem mục Đã gửi trước khi gửi lại.' : sending ? '' : 'Nháp tự lưu khi bạn gõ')}
      </span>
      <ConfirmButton className="text-button" label="Bỏ nháp" question="Bỏ thư này?" confirmLabel="Bỏ" danger disabled={sending} onConfirm={onDiscard} />
    </footer>
  </form>;
}
