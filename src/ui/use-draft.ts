import { useEffect, useState } from 'react';
import { clearDraft, loadDraft, saveDraft, type Draft } from '@/shared/popup-state';

/** Lưu theo từng phím gõ, vì popup đóng ngay khi bấm ra ngoài. undefined khi không có nháp, null khi đang đọc. */
export function useDraft(key: string) {
  const [draft, setDraft] = useState<Draft | null | undefined>(null);

  useEffect(() => {
    let active = true;
    setDraft(null);
    void loadDraft(key).then((stored) => { if (active) setDraft(stored); });
    const changes = globalThis.chrome?.storage?.onChanged;
    // Chỉ nghe kết quả gửi từ service worker. Nghe mọi thay đổi sẽ ghi đè chữ đang gõ.
    const listener = (items: Record<string, chrome.storage.StorageChange>, area: string) => {
      const change = area === 'local' ? items[key] : undefined;
      if (!change) return;
      const next = change.newValue as Draft | undefined;
      if (!next || ((change.oldValue as Draft | undefined)?.sendingAt && !next.sendingAt)) setDraft(next);
    };
    changes?.addListener(listener);
    return () => { active = false; changes?.removeListener(listener); };
  }, [key]);

  const update = (next: Draft) => { setDraft(next); return saveDraft(next); };
  const discard = () => { setDraft(undefined); return clearDraft(key); };
  return { draft, update, discard };
}
