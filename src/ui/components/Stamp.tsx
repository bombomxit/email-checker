import { useState, type ReactNode } from 'react';
import { inkOf } from '@/shared/constants';
import { initials } from '@/shared/format';
import type { Account } from '@/shared/types';

const HOLE_PITCH = 5;
const HOLE_RADIUS = 1.35;

/** Viền răng cưa: đi theo chiều kim đồng hồ, mỗi lỗ là nửa hình tròn khoét vào trong. */
function perforated(width: number, height: number): string {
  const side = (length: number, point: (offset: number) => string) => {
    const holes = Math.floor(length / HOLE_PITCH);
    const gap = length / holes;
    return Array.from({ length: holes }, (_, index) => {
      const center = gap * (index + 0.5);
      return `L${point(center - HOLE_RADIUS)}A${HOLE_RADIUS} ${HOLE_RADIUS} 0 0 0 ${point(center + HOLE_RADIUS)}`;
    }).join('') + `L${point(length)}`;
  };
  return `M0 0${side(width, (x) => `${x} 0`)}${side(height, (y) => `${width} ${y}`)}${side(width, (x) => `${width - x} ${height}`)}${side(height, (y) => `0 ${height - y}`)}Z`;
}

const WIDTH = 35;
const HEIGHT = 40;
const OUTLINE = perforated(WIDTH, HEIGHT);

/** Tem trơn có vân sóng. Truyền children để in hình khác lên tem. */
export function Stamp({ color, size = 35, children }: { color?: string; size?: number; children?: ReactNode }) {
  return <svg className="stamp" width={size} height={size * HEIGHT / WIDTH} viewBox={`0 0 ${WIDTH} ${HEIGHT}`} aria-hidden="true">
    <path className="stamp-paper" d={OUTLINE} />
    <rect className="stamp-ink" x="3.5" y="3.5" width={WIDTH - 7} height={HEIGHT - 7} rx="0.5" style={color ? { fill: inkOf(color) } : undefined} />
    {children ?? <path className="stamp-waves" d="M4 14q4-4 9 0t9 0 9 0M4 20q4-4 9 0t9 0 9 0M4 26q4-4 9 0t9 0 9 0" />}
  </svg>;
}

/** Tem chân dung của một hộp thư: ảnh Google trong khung màu của hộp. Không tải được ảnh thì in chữ cái đầu. */
export function AccountStamp({ account, size }: { account: Account; size?: number }) {
  const [failedUrl, setFailedUrl] = useState<string>();
  const { avatarUrl } = account;
  return <Stamp color={account.color} size={size}>
    {avatarUrl && avatarUrl !== failedUrl
      ? <image href={avatarUrl} x="5.5" y="5.5" width={WIDTH - 11} height={HEIGHT - 11} preserveAspectRatio="xMidYMid slice" onError={() => setFailedUrl(avatarUrl)} />
      : <text x={WIDTH / 2} y={HEIGHT / 2} dy="0.36em" textAnchor="middle" fontSize="15">{initials(account.displayName)}</text>}
  </Stamp>;
}

/** Tem phong bì, đại diện cho mọi hộp thư. */
export function AllStamp() {
  return <Stamp><path className="stamp-envelope" d="M9 14h17v12H9zM9 14.5l8.5 6.5 8.5-6.5" /></Stamp>;
}

/** Ô tem trống, nét đứt. */
export function EmptyStamp({ size = 35 }: { size?: number }) {
  return <svg className="stamp-empty" width={size} height={size * HEIGHT / WIDTH} viewBox={`0 0 ${WIDTH} ${HEIGHT}`} aria-hidden="true">
    <rect x="1.5" y="1.5" width={WIDTH - 3} height={HEIGHT - 3} rx="1" />
    <path d={`M${WIDTH / 2} 14v12M${WIDTH / 2 - 6} 20h12`} />
  </svg>;
}

/** Dấu bưu điện ghi giờ và ngày nhận thư. */
export function Postmark({ at, className = '' }: { at: number; className?: string }) {
  const date = new Date(at);
  const time = date.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
  const day = date.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: '2-digit' });
  return <svg className={`postmark ${className}`} width="108" height="56" viewBox="0 0 108 56" aria-hidden="true">
    <path d="M56 17q7-5 13 0t13 0 13 0 13 0M58 25q7-5 13 0t13 0 13 0 11 0M58 33q7-5 13 0t13 0 13 0 11 0M56 41q7-5 13 0t13 0 13 0 13 0" />
    <circle cx="28" cy="28" r="27" />
    <circle cx="28" cy="28" r="23.5" />
    <text x="28" y="26" textAnchor="middle" fontSize="13" fontWeight="600">{time}</text>
    <text x="28" y="39" textAnchor="middle" fontSize="9.5" fontWeight="500">{day}</text>
  </svg>;
}
