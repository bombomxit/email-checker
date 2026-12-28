import { useCallback, useRef } from 'react';

/** Hàm có identity cố định nhưng luôn chạy bản mới nhất, để truyền vào component dùng memo. */
export function useLatest<Args extends unknown[], Result>(fn: (...args: Args) => Result): (...args: Args) => Result {
  const latest = useRef(fn);
  latest.current = fn;
  return useCallback((...args: Args) => latest.current(...args), []);
}
