import { PenLine, Plus, Settings, TriangleAlert } from 'lucide-react';
import type { Account } from '@/shared/types';
import { needsAttention } from '@/ui/use-mailbox';
import { CopyEmail } from './CopyEmail';
import { AccountStamp, AllStamp } from './Stamp';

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
  onError: (text: string) => void;
};

export function AccountRail({ accounts, selected, hasDraft, onSelect, onCompose, onAdd, onSettings, onReconnect, onRetry, onError }: Props) {
  const total = accounts.reduce((sum, account) => sum + account.unreadCount, 0);
  return <aside className="rail">
    <button className="button button-primary compose-button" onClick={onCompose}><PenLine size={15} />{hasDraft ? 'Viết tiếp nháp' : 'Soạn thư'}</button>
    <nav aria-label="Hộp thư">
      <ul>
        {accounts.length > 1 && <li><Box name="Tất cả" hint={`${accounts.length} hộp thư`} unread={total} active={selected === 'all'} onClick={() => onSelect('all')} /></li>}
        {accounts.map((account) => <li key={account.id}>
          <Box name={account.displayName} account={account} unread={account.unreadCount} active={selected === account.id || accounts.length === 1} onClick={() => onSelect(account.id)} />
          <CopyEmail email={account.email} onError={onError} />
          {needsAttention(account) && <div className="box-alert">
            <TriangleAlert size={13} />
            {account.status === 'needs_reauth'
              ? <button title="Phiên Google đã hết" onClick={() => onReconnect(account)}>Đăng nhập lại</button>
              : <button title={account.lastError} onClick={() => onRetry(account)}>Lỗi, thử lại</button>}
          </div>}
        </li>)}
      </ul>
    </nav>
    <div className="rail-foot">
      <button className="rail-add" onClick={onAdd}><Plus size={16} />Thêm hộp thư</button>
      <button className="icon-button" title="Cài đặt" aria-label="Cài đặt" onClick={onSettings}><Settings size={17} /></button>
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
