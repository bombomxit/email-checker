export interface NotificationSettings {
  enabled: boolean;
  soundEnabled: boolean;
  groupingEnabled: boolean;
  quietHoursEnabled: boolean;
  quietHoursStart: string;
  quietHoursEnd: string;
  enabledAccountIds: string[];
}

const STORAGE_KEY = 'notificationSettings';

export const DEFAULT_NOTIFICATION_SETTINGS: NotificationSettings = {
  enabled: true,
  soundEnabled: true,
  groupingEnabled: true,
  quietHoursEnabled: false,
  quietHoursStart: '22:00',
  quietHoursEnd: '07:00',
  enabledAccountIds: [],
};

type StorageLike = { get(keys: string | string[]): Promise<Record<string, unknown>>; set(values: Record<string, unknown>): Promise<void> };

const getStorage = (): StorageLike | undefined => {
  const chromeApi = (globalThis as typeof globalThis & { chrome?: { storage?: { local?: StorageLike } } }).chrome;
  return chromeApi?.storage?.local;
};

export async function loadNotificationSettings(): Promise<NotificationSettings> {
  const storage = getStorage();
  if (!storage) return { ...DEFAULT_NOTIFICATION_SETTINGS };
  const result = await storage.get(STORAGE_KEY);
  return { ...DEFAULT_NOTIFICATION_SETTINGS, ...(result[STORAGE_KEY] as Partial<NotificationSettings> | undefined) };
}

export async function saveNotificationSettings(settings: NotificationSettings): Promise<void> {
  const storage = getStorage();
  if (storage) await storage.set({ [STORAGE_KEY]: settings });
}

export function isQuietHours(settings: NotificationSettings, now = new Date()): boolean {
  if (!settings.quietHoursEnabled) return false;
  const current = now.getHours() * 60 + now.getMinutes();
  const [startHour, startMinute] = settings.quietHoursStart.split(':').map(Number);
  const [endHour, endMinute] = settings.quietHoursEnd.split(':').map(Number);
  const start = startHour * 60 + startMinute;
  const end = endHour * 60 + endMinute;
  return start <= end ? current >= start && current < end : current >= start || current < end;
}
