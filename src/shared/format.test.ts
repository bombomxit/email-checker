import { describe, expect, it } from 'vitest';
import { dayGroup, fileSize, initials, senderName, shortTime, tabCount } from './format';

describe('format', () => {
  it('reads the sender name from an address header', () => {
    expect(senderName('"Lan Phạm" <lan@example.com>')).toBe('Lan Phạm');
    expect(senderName('<lan@example.com>')).toBe('lan@example.com');
    expect(senderName('lan@example.com')).toBe('lan@example.com');
  });

  it('groups by calendar day, not by 24 hours', () => {
    const now = new Date(2026, 11, 25, 0, 30);
    expect(dayGroup(new Date(2026, 11, 25, 0, 1).getTime(), now)).toBe('Hôm nay');
    expect(dayGroup(new Date(2026, 11, 24, 23, 59).getTime(), now)).toBe('Hôm qua');
    expect(dayGroup(new Date(2026, 11, 20).getTime(), now)).toBe('Trong tuần');
    expect(dayGroup(new Date(2026, 10, 1).getTime(), now)).toBe('Cũ hơn');
    expect(shortTime(new Date(2025, 0, 2).getTime(), now)).toContain('2025');
  });

  it('writes file sizes the Vietnamese way', () => {
    expect([512, 2_048, 1_572_864, 26_214_400].map(fileSize)).toEqual(['512 B', '2 KB', '1,5 MB', '25 MB']);
  });

  it('shortens only counts that would not fit on a tab', () => {
    expect([0, 999, 1_000, 3_902, 9_999, 12_480].map(tabCount)).toEqual(['0', '999', '1k', '3,9k', '9,9k', '12k']);
  });

  it('builds avatar initials from names, addresses and odd senders', () => {
    expect(['Lan Phạm', 'Phòng Đào tạo Sau đại học', 'GitHub', 'no-reply@example.com', '[Jira] 🎉 Đỗ', '🎉', ''].map(initials)).toEqual(['LP', 'PH', 'G', 'N', 'JĐ', '?', '?']);
  });
});
