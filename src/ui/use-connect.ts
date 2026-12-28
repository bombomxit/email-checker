import { useEffect, useState } from 'react';
import { clearConnectState, CONNECT_KEY, loadConnectState, setConnectState, type ConnectState } from '@/accounts/connect-flow';
import { askWorker, inExtension } from '@/shared/messages';

const SEEN_AFTER_MS = 1_500;

/** Theo dõi luồng đăng nhập do service worker chạy. undefined khi chưa bắt đầu, null khi chưa đọc xong. */
export function useConnect() {
  const [state, setState] = useState<ConnectState | null | undefined>(null);

  useEffect(() => {
    void loadConnectState().then(setState);
    const changes = globalThis.chrome?.storage?.onChanged;
    if (!changes) return;
    const listener = (items: Record<string, chrome.storage.StorageChange>, area: string) => {
      const next = area === 'session' ? items[CONNECT_KEY]?.newValue as ConnectState | undefined : undefined;
      if (next) setState(next);
    };
    changes.addListener(listener);
    return () => changes.removeListener(listener);
  }, []);

  // Kết quả đã xem thì không hiện lại ở lần mở popup sau. Chờ một nhịp phòng khi popup vừa mở đã bị đóng.
  const finished = state?.phase === 'done' || state?.phase === 'error';
  useEffect(() => {
    if (!finished) return;
    const timer = setTimeout(() => void clearConnectState(), SEEN_AFTER_MS);
    return () => clearTimeout(timer);
  }, [finished]);

  const start = async (email?: string) => {
    if (!inExtension()) {
      setState({ phase: 'error', code: 'identity_unavailable', text: 'Hãy mở từ extension đã cài để đăng nhập Google' });
      return;
    }
    const waiting: ConnectState = { phase: 'waiting', email };
    setState(waiting);
    await setConnectState(waiting);
    await askWorker({ type: 'connect', email });
  };

  const reset = async () => {
    setState(undefined);
    await clearConnectState();
  };

  return { state, start, reset };
}

export type Connect = ReturnType<typeof useConnect>;
