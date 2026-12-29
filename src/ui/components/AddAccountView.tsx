import { useEffect, useState, type ReactNode } from 'react';
import { ArrowLeft, ExternalLink } from 'lucide-react';
import { accountService } from '@/accounts/account-service';
import { ACCOUNT_COLORS } from '@/shared/constants';
import { oauthAudienceUrl } from '@/shared/gmail-url';
import type { Account } from '@/shared/types';
import type { Connect } from '@/ui/use-connect';
import { GoogleButton } from './GoogleButton';
import { AccountStamp, EmptyStamp, Postmark, Stamp } from './Stamp';

type Props = { connect: Connect; accounts: Account[]; onBack?: () => void; onOpen: (account: Account) => void; onDemo?: () => void };

export function AddAccountView({ connect, accounts, onBack, onOpen, onDemo }: Props) {
  const state = connect.state ?? undefined;
  const account = state && 'accountId' in state ? accounts.find((item) => item.id === state.accountId) : undefined;
  const finish = async (target?: Account) => {
    await connect.reset();
    if (target) onOpen(target);
    else onBack?.();
  };

  return <section className={`view add-view ${onBack ? '' : 'add-first'}`} aria-label="Thêm hộp thư">
    {onBack && <div className="toolbar"><button className="icon-button" aria-label="Quay lại" title="Quay lại (Esc)" onClick={() => void finish()}><ArrowLeft size={18} /></button></div>}
    <div className="add-body">
      <Envelope account={account} email={state && 'email' in state ? state.email : undefined} phase={state?.phase} />
      <div className="add-copy" aria-live="polite">
        {!state && <Start first={accounts.length === 0} onStart={() => void connect.start()} onDemo={onDemo} />}
        {state?.phase === 'waiting' && <>
          <h1>Chọn tài khoản ở cửa sổ Google</h1>
          <p>Chọn email rồi bấm cho phép. Xong là InboxPilot tự mở lại đúng chỗ này.</p>
          <div className="add-actions"><button className="button" onClick={() => void connect.reset()}>Hủy</button></div>
          <TestUserHelp title={BLOCKED_TITLE} last="Đóng cửa sổ Google rồi thử lại." />
        </>}
        {state?.phase === 'syncing' && <>
          <h1>Đang lấy thư về</h1>
          <p>{account?.email ?? 'Tài khoản vừa thêm'} đã vào được. Lần đầu mất vài giây.</p>
        </>}
        {state?.phase === 'done' && account && <Done key={account.id} account={account} isNew={state.isNew} onOpen={() => void finish(account)} onMore={() => void connect.start()} />}
        {state?.phase === 'done' && !account && <>
          <h1>Đã thêm hộp thư</h1>
          <div className="add-actions"><button className="button button-primary" onClick={() => void finish()}>Xem hộp thư</button></div>
        </>}
        {state?.phase === 'error' && <Failed code={state.code} text={state.text} onRetry={() => void connect.start(state.email)} />}
      </div>
    </div>
  </section>;
}

function Start({ first, onStart, onDemo }: { first: boolean; onStart: () => void; onDemo?: () => void }) {
  return <>
    <h1>{first ? 'Gom mọi hộp thư Gmail về một chỗ' : 'Thêm một hộp thư nữa'}</h1>
    <p>Gmail cá nhân hay mail công ty dùng Google đều được. Thư chỉ lưu trên trình duyệt này.</p>
    <div className="add-actions">
      <GoogleButton label="Chọn tài khoản Google" onClick={onStart} />
      {onDemo && <button className="text-button" onClick={onDemo}>Xem thử với thư mẫu</button>}
    </div>
    <TestUserHelp title="Email mới phải thêm vào Test users trước" last="Quay lại đây và chọn tài khoản." />
  </>;
}

const BLOCKED_TITLE = 'Google báo “Access blocked” (lỗi 403)?';

/** App OAuth đang ở chế độ Testing, email chưa có trong Test users thì Google chặn. */
function TestUserHelp({ title, last, alert }: { title: string; last: string; alert?: boolean }) {
  return <section className="add-help" data-alert={alert || undefined}>
    <h2>{title}</h2>
    <ol>
      <li>Mở <a href={oauthAudienceUrl()} target="_blank" rel="noreferrer">trang Audience<ExternalLink size={12} /></a> bằng tài khoản quản lý Google Cloud.</li>
      <li>Ở Test users, bấm Add users, nhập email rồi bấm Save.</li>
      <li>{last}</li>
    </ol>
    <p>Mail công ty vẫn bị chặn sau bước này thì cần quản trị viên Google Workspace cho phép app.</p>
  </section>;
}

function Failed({ code, text, onRetry }: { code: string; text: string; onRetry: () => void }) {
  // Google hiện trang chặn ngay trong cửa sổ của họ, extension chỉ biết là cửa sổ đã đóng.
  const closed = code === 'oauth_cancelled';
  return <>
    <h1>Chưa thêm được hộp thư</h1>
    <p>{closed ? 'Cửa sổ Google đã đóng trước khi cấp quyền. Nếu bạn tự đóng, chỉ cần thử lại.' : `${text}.`}</p>
    {closed && <TestUserHelp title={BLOCKED_TITLE} last="Bấm Thử lại." alert />}
    <div className="add-actions"><GoogleButton label="Thử lại" onClick={onRetry} /></div>
  </>;
}

function Done({ account, isNew, onOpen, onMore }: { account: Account; isNew: boolean; onOpen: () => void; onMore: () => void }) {
  return <>
    <h1>{isNew ? 'Hộp thư đã sẵn sàng' : 'Đã đăng nhập lại'}</h1>
    <p>{account.unreadCount > 0 ? `Có ${account.unreadCount.toLocaleString('vi-VN')} thư chưa đọc.` : 'Không có thư chưa đọc.'}{isNew && ' Đặt tên và chọn màu tem để dễ nhận ra.'}</p>
    {isNew && <AccountLook account={account} />}
    <div className="add-actions">
      <button className="button button-primary" onClick={onOpen}>Xem hộp thư</button>
      <button className="button" onClick={onMore}>Thêm hộp thư nữa</button>
    </div>
  </>;
}

/** Tên và màu tem, lưu ngay khi đổi. Dùng chung cho màn thêm hộp thư và cài đặt. */
export function AccountLook({ account }: { account: Account }) {
  const [name, setName] = useState(account.displayName);
  const save = (changes: Partial<Pick<Account, 'displayName' | 'color'>>) => void accountService.updateAccount(account.id, { displayName: name.trim() || account.displayName, color: account.color, ...changes });
  return <div className="look">
    <label className="look-name"><span>Tên hộp thư</span><input value={name} maxLength={40} onChange={(event) => { setName(event.target.value); if (event.target.value.trim()) save({ displayName: event.target.value.trim() }); }} onBlur={() => { if (!name.trim()) setName(account.displayName); }} /></label>
    <div className="look-colors" role="radiogroup" aria-label="Màu tem">{ACCOUNT_COLORS.map((color, index) => <button key={color} type="button" role="radio" aria-checked={account.color === color} aria-label={`Màu ${index + 1}`} onClick={() => save({ color })}><Stamp color={color} size={24} /></button>)}</div>
  </div>;
}

function Envelope({ account, email, phase }: { account?: Account; email?: string; phase?: 'waiting' | 'syncing' | 'done' | 'error' }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { if (phase === 'done') setNow(Date.now()); }, [phase]);
  const address: ReactNode = account
    ? <><strong>{account.displayName}</strong><span>{account.email}</span></>
    : email ? <span>{email}</span> : <><i /><i /></>;
  return <div className="envelope" data-phase={phase ?? 'start'} aria-hidden="true">
    <div className="envelope-address">{address}</div>
    <div className="envelope-post">
      {phase === 'done' && <Postmark at={now} className="postmark-press" />}
      {account ? <AccountStamp account={account} size={62} /> : <EmptyStamp size={62} />}
    </div>
  </div>;
}
