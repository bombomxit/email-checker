/** Khóa dùng chung giữa popup, dashboard và service worker. Tự nhả khi context bị đóng. */
export async function withLock<T>(name: string, task: () => Promise<T>, waitMs?: number): Promise<T> {
  const locks = globalThis.navigator?.locks;
  if (!locks) return task();
  const options: LockOptions = waitMs ? { signal: AbortSignal.timeout(waitMs) } : {};
  return (await locks.request(name, options, task)) as T;
}
