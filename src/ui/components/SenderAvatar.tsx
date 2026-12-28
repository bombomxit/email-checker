import type { CSSProperties } from 'react';
import { emailOf } from '@/shared/address';
import { ACCOUNT_COLORS } from '@/shared/constants';
import { initials, senderName } from '@/shared/format';

/** Cùng một địa chỉ luôn ra cùng một màu. */
const toneOf = (email: string) => ACCOUNT_COLORS[[...email.toLowerCase()].reduce((hash, char) => (hash * 31 + char.charCodeAt(0)) >>> 0, 0) % ACCOUNT_COLORS.length];

/** Gmail API không trả ảnh của người gửi, nên dùng chữ cái đầu. Tên đã ghi ngay bên cạnh nên không cần đọc lại. */
export function SenderAvatar({ address, size = 32 }: { address: string; size?: number }) {
  return <span className="avatar" aria-hidden="true" style={{ '--tone': toneOf(emailOf(address)), width: size, height: size, fontSize: size * 0.38 } as CSSProperties}>{initials(senderName(address))}</span>;
}
