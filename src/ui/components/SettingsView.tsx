import { useEffect, useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import { accountService } from '@/accounts/account-service';
import { DEFAULT_NOTIFICATION_SETTINGS, loadNotificationSettings, saveNotificationSettings, type NotificationSettings } from '@/notifications/notification-settings';
import { appVersion } from '@/shared/app-version';
import { AUTHOR } from '@/shared/constants';
import { errorMessage } from '@/shared/error-message';
import type { Account } from '@/shared/types';
import { db } from '@/storage/db';
import { AccountLook } from './AddAccountView';
import { ConfirmButton } from './ConfirmButton';
import { AccountStamp } from './Stamp';

type ToggleKey = 'enabled' | 'soundEnabled' | 'groupingEnabled' | 'quietHoursEnabled';

const SHORTCUTS: [string, string][] = [
  ['J', 'Thư sau'], ['K', 'Thư trước'], ['Enter', 'Mở thư'], ['Esc', 'Quay lại'],
  ['R', 'Trả lời'], ['A', 'Trả lời tất cả'], ['C', 'Soạn thư'], ['/', 'Tìm kiếm'],
  ['E', 'Lưu trữ'], ['#', 'Xóa'], ['U', 'Đổi đã đọc, chưa đọc'], ['S', 'Gắn hoặc bỏ sao'], ['X', 'Chọn thư'], ['⌘ Enter', 'Gửi thư'], ['Alt ↑ ↓', 'Đổi chỗ hộp thư'],
];

export function SettingsView({ accounts, onBack, onAdd, onReconnect, onCleared, onError }: { accounts: Account[]; onBack: () => void; onAdd: () => void; onReconnect: (account: Account) => void; onCleared: () => void; onError: (text: string) => void }) {
  const [settings, setSettings] = useState<NotificationSettings>(DEFAULT_NOTIFICATION_SETTINGS);
  const [editing, setEditing] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [missingPhotoAccess, setMissingPhotoAccess] = useState<string[]>([]);

  useEffect(() => {
    void loadNotificationSettings().then(setSettings);
    void accountService.listMissingPhotoAccess().then(setMissingPhotoAccess);
  }, []);

  const change = (patch: Partial<NotificationSettings>) => {
    const next = { ...settings, ...patch };
    setSettings(next);
    void saveNotificationSettings(next);
  };

  const run = async (task: () => Promise<void>) => {
    setBusy(true);
    try {
      await task();
    } catch (error) {
      onError(errorMessage(error));
    } finally {
      setBusy(false);
    }
  };

  const clearAll = () => run(async () => {
    for (const account of accounts) await accountService.removeAccount(account);
    await Promise.all(db.tables.map((table) => table.clear()));
    await globalThis.chrome?.storage?.local?.clear();
    await globalThis.chrome?.storage?.session?.clear();
    onCleared();
  });

  const toggle = (key: ToggleKey, label: string, hint?: string) => <label className="setting">
    <span className="setting-text"><span>{label}</span>{hint && <small>{hint}</small>}</span>
    <input type="checkbox" role="switch" className="switch" disabled={key !== 'enabled' && !settings.enabled} checked={settings[key]} onChange={(event) => change({ [key]: event.target.checked })} />
  </label>;

  const time = (key: 'quietHoursStart' | 'quietHoursEnd', label: string) => <label>{label}
    <input type="time" required value={settings[key]} onChange={(event) => { if (event.target.value) change({ [key]: event.target.value }); }} />
  </label>;

  return <section className="view settings-view" aria-label="Cài đặt">
    <div className="toolbar"><button className="icon-button" aria-label="Quay lại" title="Quay lại (Esc)" onClick={onBack}><ArrowLeft size={18} /></button><h1>Cài đặt</h1></div>
    <div className="settings-scroll">
      <section>
        <h2>Hộp thư</h2>
        {accounts.map((account) => <div className="setting-box" key={account.id}>
          <div className="setting">
            <AccountStamp account={account} size={30} />
            <span className="setting-text"><span>{account.displayName}</span><small>{account.provider === 'google' ? account.email : `${account.email}, thư mẫu`}</small></span>
            {account.status === 'needs_reauth' && <button className="button button-small" onClick={() => onReconnect(account)}>Đăng nhập lại</button>}
            {account.status !== 'needs_reauth' && missingPhotoAccess.includes(account.id) && <button className="button button-small" title="Google chưa cho phép xem ảnh đại diện của hộp thư này" onClick={() => onReconnect(account)}>Cấp quyền ảnh</button>}
            <button className="text-button" aria-expanded={editing === account.id} onClick={() => setEditing(editing === account.id ? undefined : account.id)}>{editing === account.id ? 'Xong' : 'Sửa'}</button>
          </div>
          {editing === account.id && <div className="setting-edit">
            <AccountLook account={account} />
            <ConfirmButton label="Ngắt kết nối" className="button button-small button-quiet-danger" question="Xóa hộp này khỏi InboxPilot? Thư trong Gmail vẫn còn." confirmLabel="Ngắt kết nối" danger disabled={busy} onConfirm={() => void run(() => accountService.removeAccount(account))} />
          </div>}
        </div>)}
        <button className="text-button" onClick={onAdd}>Thêm hộp thư</button>
      </section>

      <section>
        <h2>Thông báo thư mới</h2>
        {toggle('enabled', 'Hiện thông báo trên máy tính')}
        {toggle('soundEnabled', 'Phát âm thanh')}
        {toggle('groupingEnabled', 'Gộp thông báo', 'Khi một hộp có hơn 3 thư mới cùng lúc')}
        {toggle('quietHoursEnabled', 'Giờ yên lặng', 'Vẫn nhận thư nhưng không hiện thông báo')}
        {settings.enabled && settings.quietHoursEnabled && <div className="setting setting-times">{time('quietHoursStart', 'Từ')}{time('quietHoursEnd', 'Đến')}</div>}
      </section>

      <section>
        <h2>Phím tắt</h2>
        <dl className="shortcuts">{SHORTCUTS.map(([key, label]) => <div key={key}><dt><kbd>{key}</kbd></dt><dd>{label}</dd></div>)}</dl>
      </section>

      <section>
        <h2>Dữ liệu trên máy này</h2>
        <p>Thư đã tải, thư nháp và phiên đăng nhập chỉ nằm trong trình duyệt này. Xóa ở đây không ảnh hưởng tới thư trong Gmail.</p>
        <ConfirmButton label="Xóa toàn bộ dữ liệu" className="button button-quiet-danger" question="Ngắt mọi hộp thư và xóa hết dữ liệu trên máy này?" confirmLabel="Xóa hết" danger disabled={busy} onConfirm={() => void clearAll()} />
      </section>

      <section>
        <h2>Giới thiệu</h2>
        <div className="setting"><span className="setting-text">Phiên bản</span><span>InboxPilot {appVersion() ? `v${appVersion()}` : '(bản chạy thử)'}</span></div>
        <div className="setting"><span className="setting-text">Tác giả</span><a className="author" href={AUTHOR.url} target="_blank" rel="noreferrer">{AUTHOR.name}</a></div>
      </section>
    </div>
  </section>;
}
