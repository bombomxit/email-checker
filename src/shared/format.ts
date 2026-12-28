export function senderName(from: string): string {
  const name = from.replace(/\s*<[^>]*>\s*$/, '').replace(/^"|"$/g, '').trim();
  return name || from.replace(/[<>]/g, '');
}

/** Chữ cái đầu của từ đầu và từ cuối. Tên là địa chỉ email thì chỉ lấy một chữ. */
export function initials(name: string): string {
  const words = name.normalize('NFC').replace(/@.*$/, '').split(/\s+/).flatMap((word) => word.match(/[\p{L}\p{N}]/u)?.[0] ?? []);
  return (words.length > 1 ? words[0] + words[words.length - 1] : words[0] ?? '?').toUpperCase();
}

const startOfDay = (date: Date) => new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();

function daysAgo(timestamp: number, now: Date): number {
  return Math.round((startOfDay(now) - startOfDay(new Date(timestamp))) / 86_400_000);
}

export function dayGroup(timestamp: number, now = new Date()): string {
  const days = daysAgo(timestamp, now);
  if (days <= 0) return 'Hôm nay';
  if (days === 1) return 'Hôm qua';
  return days < 7 ? 'Trong tuần' : 'Cũ hơn';
}

export function shortTime(timestamp: number, now = new Date()): string {
  const date = new Date(timestamp);
  if (daysAgo(timestamp, now) <= 1) return date.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
  const sameYear = date.getFullYear() === now.getFullYear();
  return date.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', ...(sameYear ? {} : { year: 'numeric' }) });
}

export const fullTime = (timestamp: number) => new Date(timestamp).toLocaleString('vi-VN', { weekday: 'long', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });

/** Viết gọn số trên tab để đủ chỗ: 3,9k, 12k. Làm tròn xuống để không báo thừa. */
export function tabCount(count: number): string {
  if (count < 1_000) return String(count);
  const thousands = count < 10_000 ? Math.floor(count / 100) / 10 : Math.floor(count / 1_000);
  return `${thousands.toLocaleString('vi-VN')}k`;
}

export function fileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const units = ['KB', 'MB', 'GB'];
  let value = bytes / 1024;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) { value /= 1024; unit++; }
  return `${value.toLocaleString('vi-VN', { maximumFractionDigits: value < 10 ? 1 : 0 })} ${units[unit]}`;
}
