import type { Account } from '@/shared/types';

/** Xếp theo thứ tự người dùng đã kéo. Hộp thư chưa có vị trí, như hộp vừa thêm, nằm cuối và giữ nguyên thứ tự đang có. */
export const sortByPosition = (accounts: Account[]): Account[] => {
  const at = (account: Account) => account.position ?? Number.MAX_SAFE_INTEGER;
  return [...accounts].sort((a, b) => at(a) - at(b));
};

export function moveItem<T>(items: T[], from: number, to: number): T[] {
  const next = [...items];
  next.splice(to, 0, ...next.splice(from, 1));
  return next;
}
