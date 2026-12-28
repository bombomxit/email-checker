import { useEffect, useState } from 'react';
import { liveQuery } from 'dexie';

/** Tự render lại khi IndexedDB đổi, kể cả khi service worker là bên ghi. */
export function useLiveQuery<T>(query: () => Promise<T>, deps: unknown[]): T | undefined {
  const [value, setValue] = useState<T>();
  useEffect(() => {
    const subscription = liveQuery(query).subscribe({ next: setValue, error: (error) => console.error('Không đọc được dữ liệu cục bộ', error) });
    return () => subscription.unsubscribe();
  }, deps);
  return value;
}
