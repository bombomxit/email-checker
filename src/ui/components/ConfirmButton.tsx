import { useState, type ReactNode } from 'react';

type Props = { label: ReactNode; title?: string; question: string; confirmLabel: string; className?: string; disabled?: boolean; danger?: boolean; onConfirm: () => void };

/** Hỏi lại ngay tại chỗ, không dùng window.confirm vì hộp thoại làm popup mất focus. */
export function ConfirmButton({ label, title, question, confirmLabel, className = 'button', disabled, danger, onConfirm }: Props) {
  const [asking, setAsking] = useState(false);
  if (!asking) return <button type="button" className={className} title={title} aria-label={title} disabled={disabled} onClick={() => setAsking(true)}>{label}</button>;
  return <span className="confirm" role="group" aria-label={question}>
    <span>{question}</span>
    <button type="button" className={`button button-small ${danger ? 'button-danger' : 'button-primary'}`} autoFocus onClick={() => { setAsking(false); onConfirm(); }}>{confirmLabel}</button>
    <button type="button" className="button button-small" onClick={() => setAsking(false)}>Thôi</button>
  </span>;
}
