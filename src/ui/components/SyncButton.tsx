import { useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { SYNC_ALARM_NAME, SYNC_INTERVAL_MINUTES } from '@/shared/constants';
import { shortTime } from '@/shared/format';
import type { Account } from '@/shared/types';

/** Nhanh hơn 1 giây để số không bị nhảy cóc khi nhịp đếm lệch với lịch. */
const TICK_MS = 500;

type Props = { scope: Account[]; syncing: boolean; onSync: () => void };

/** Tách riêng để mỗi giây chỉ vẽ lại nút này, không vẽ lại cả danh sách. */
export function SyncButton({ scope, syncing, onSync }: Props) {
  // Lịch nền bỏ qua hộp demo và hộp cần đăng nhập lại.
  const scheduled = scope.some((account) => account.provider === 'google' && account.status !== 'needs_reauth');
  // Người dùng vừa bấm thì xong mới đếm lại, nên trong lúc chạy để trống số.
  const seconds = useNextSync(scheduled && !syncing);
  const lastSync = Math.max(0, ...scope.map((account) => account.lastSyncedAt ?? 0));
  const checking = syncing || scope.some((account) => account.status === 'syncing');
  const title = [
    lastSync > 0 ? `Kiểm tra mọi hộp thư ngay, lần cuối lúc ${shortTime(lastSync)}` : 'Kiểm tra mọi hộp thư ngay',
    ...(scheduled ? [`Tự kiểm tra mỗi ${SYNC_INTERVAL_MINUTES * 60} giây`] : []),
  ].join('\n');
  return <button className="tool sync-button" disabled={syncing} aria-label="Cập nhật thư" title={title} onClick={onSync}>
    <RefreshCw size={17} className={checking ? 'spin' : ''} />
    {scheduled && <span className="sync-seconds" aria-hidden="true">{seconds !== undefined && `${seconds}s`}</span>}
  </button>;
}

/** Số giây tới lượt kiểm tra nền kế tiếp, đọc từ lịch thật của trình duyệt. undefined khi không có lịch. */
function useNextSync(enabled: boolean): number | undefined {
  const [seconds, setSeconds] = useState<number>();
  useEffect(() => {
    const alarms = globalThis.chrome?.alarms;
    if (!alarms || !enabled) return setSeconds(undefined);
    let active = true;
    const tick = async () => {
      const alarm = await alarms.get(SYNC_ALARM_NAME);
      if (active) setSeconds(alarm && Math.max(0, Math.ceil((alarm.scheduledTime - Date.now()) / 1000)));
    };
    void tick();
    const timer = setInterval(() => void tick(), TICK_MS);
    return () => { active = false; clearInterval(timer); };
  }, [enabled]);
  return seconds;
}
