import type { MouseEvent } from 'react';
import { Moon, PenLine, Settings, Sun, TriangleAlert } from 'lucide-react';
import { appVersion } from '@/shared/app-version';
import { AUTHOR } from '@/shared/constants';
import type { Account } from '@/shared/types';
import { useTheme } from '@/ui/theme';
import { needsAttention } from '@/ui/use-mailbox';
import { useReorder } from '@/ui/use-reorder';
import { CopyEmail } from './CopyEmail';
import { AccountStamp, AllStamp, EmptyStamp } from './Stamp';

type Props = {
  accounts: Account[];
  selected: string;
  hasDraft: boolean;
  onSelect: (id: string) => void;
  onCompose: () => void;
  onAdd: () => void;
  onSettings: () => void;
  onReconnect: (account: Account) => void;
  onRetry: (account: Account) => void;
  onReorder: (ids: string[]) => void;
  onError: (text: string) => void;
};

/** Bấm chuột xong thì nhả focus, nếu không lần gõ phím kế tiếp Chrome vẽ viền quanh nút vừa bấm. detail = 0 là bấm bằng phím. */
const releaseFocus = (event: MouseEvent) => {
  if (event.detail > 0) (event.target as Element).closest('button')?.blur();
};

export function AccountRail({ accounts, selected, hasDraft, onSelect, onCompose, onAdd, onSettings, onReconnect, onRetry, onReorder, onError }: Props) {
  const { theme, toggleTheme } = useTheme();
  const { listProps, rowProps } = useReorder(accounts.map((account) => account.id), onReorder);
  const themeLabel = theme === 'dark' ? 'Chuyển sang nền sáng' : 'Chuyển sang nền tối';
  const total = accounts.reduce((sum, account) => sum + account.unreadCount, 0);
  return <aside className="rail" onClick={releaseFocus}>
    <button className="button button-primary compose-button" onClick={onCompose}><PenLine size={15} />{hasDraft ? 'Viết tiếp nháp' : 'Soạn thư'}</button>
    <nav aria-label="Hộp thư">
      <ul {...listProps}>
        {accounts.length > 1 && <li><Box name="Tất cả" hint={`${accounts.length} hộp thư`} unread={total} active={selected === 'all'} onClick={() => onSelect('all')} /></li>}
        {accounts.map((account, index) => <li key={account.id} {...rowProps(account.id, index)}>
          <Box name={account.displayName} account={account} unread={account.unreadCount} active={selected === account.id || accounts.length === 1} onClick={() => onSelect(account.id)} />
          <CopyEmail email={account.email} onError={onError} />
          {needsAttention(account) && <div className="box-alert">
            <TriangleAlert size={13} />
            {account.status === 'needs_reauth'
              ? <button title="Phiên Google đã hết" onClick={() => onReconnect(account)}>Đăng nhập lại</button>
              : <button title={account.lastError} onClick={() => onRetry(account)}>Lỗi, thử lại</button>}
          </div>}
        </li>)}
        <li><button className="rail-add" onClick={onAdd}>
          <EmptyStamp />
          <span className="box-text"><span className="box-name">Thêm hộp thư</span><span className="box-hint">Gmail hoặc mail công ty</span></span>
        </button></li>
      </ul>
    </nav>
    <div className="rail-foot">
      <button className="rail-settings" onClick={onSettings}><Settings size={17} />Cài đặt</button>
      <button className="theme-switch" data-theme={theme} title={themeLabel} aria-label={themeLabel} onClick={toggleTheme}><span><Sun size={15} /></span><span><Moon size={15} /></span></button>
      <p className="rail-about"><a className="author" href={AUTHOR.url} target="_blank" rel="noreferrer" title={`Tác giả: ${AUTHOR.name}`}>{AUTHOR.name}</a>{appVersion() && <span>v{appVersion()}</span>}</p>
    </div>
  </aside>;
}

function Box({ name, hint, account, unread, active, onClick }: { name: string; hint?: string; account?: Account; unread: number; active: boolean; onClick: () => void }) {
  return <button className="box" aria-current={active || undefined} title={account?.email} onClick={onClick}>
    <span className="box-stamp">
      {account ? <AccountStamp account={account} /> : <AllStamp />}
      {unread > 0 && <span className="box-unread" aria-hidden="true">{unread > 999 ? '999+' : unread}</span>}
    </span>
    <span className="box-text">
      <span className="box-name">{name}</span>
      <span className="box-hint">{account ? <EmailText email={account.email} /> : hint}</span>
      <span className="sr-only">{unread > 0 ? `${unread} thư chưa đọc` : 'Không có thư chưa đọc'}</span>
    </span>
  </button>;
}

/** Cột hẹp nên email dài xuống dòng, ưu tiên ngắt ngay trước @ cho dễ đọc. */
function EmailText({ email }: { email: string }) {
  const at = email.lastIndexOf('@');
  return <>{email.slice(0, at)}<span className="box-domain">{email.slice(at)}</span></>;
}
