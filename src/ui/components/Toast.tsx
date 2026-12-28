import { useEffect } from 'react';
import { X } from 'lucide-react';
import type { Notice } from '@/ui/use-mailbox';

const VISIBLE_MS = 6_000;

/** Thông báo thường tự tắt. Lỗi ở lại tới khi người dùng đóng. */
export function Toast({ notice, onClose }: { notice?: Notice; onClose: () => void }) {
  useEffect(() => {
    if (!notice || notice.error) return;
    const timer = setTimeout(onClose, VISIBLE_MS);
    return () => clearTimeout(timer);
  }, [notice]);
  return <div className="toast-region" role={notice?.error ? 'alert' : 'status'}>
    {notice && <div className={`toast ${notice.error ? 'toast-error' : ''}`}>
      <span>{notice.text}</span>
      {notice.undo && <button className="toast-action" onClick={notice.undo}>Hoàn tác</button>}
      <button className="icon-button" aria-label="Đóng thông báo" onClick={onClose}><X size={16} /></button>
    </div>}
  </div>;
}
