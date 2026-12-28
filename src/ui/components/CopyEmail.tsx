import { useEffect, useState } from 'react';
import { Check, Copy } from 'lucide-react';

const COPIED_MS = 1_500;

/** Báo kết quả ngay tại nút, không dùng toast để khỏi che mất nút Hoàn tác đang hiện. */
export function CopyEmail({ email, onError }: { email: string; onError: (text: string) => void }) {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), COPIED_MS);
    return () => clearTimeout(timer);
  }, [copied]);
  const copy = () => navigator.clipboard.writeText(email).then(() => setCopied(true), () => onError('Chưa copy được email, hãy thử lại'));
  return <button className="copy-email" aria-label={`Copy email ${email}`} title={`Copy ${email}`} onClick={() => void copy()}>
    {copied ? <><Check size={13} /><span role="status">Đã copy</span></> : <Copy size={13} />}
  </button>;
}
