/** chrome.storage trong extension, Web Storage khi chạy bằng dev server. session mất khi đóng trình duyệt. */
type Area = 'local' | 'session';

const extensionArea = (area: Area) => globalThis.chrome?.storage?.[area];
const webArea = (area: Area) => area === 'local' ? localStorage : sessionStorage;

export async function kvGet<T>(area: Area, key: string): Promise<T | undefined> {
  const storage = extensionArea(area);
  if (storage) return (await storage.get(key))[key] as T | undefined;
  const raw = webArea(area).getItem(key);
  return raw ? JSON.parse(raw) as T : undefined;
}

export async function kvSet(area: Area, key: string, value: unknown): Promise<void> {
  const storage = extensionArea(area);
  if (storage) await storage.set({ [key]: value });
  else webArea(area).setItem(key, JSON.stringify(value));
}

export async function kvRemove(area: Area, key: string): Promise<void> {
  const storage = extensionArea(area);
  if (storage) await storage.remove(key);
  else webArea(area).removeItem(key);
}
