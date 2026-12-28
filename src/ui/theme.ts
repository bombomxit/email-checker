import { useEffect, useState } from 'react';

export type Theme = 'light' | 'dark';

/** Dùng localStorage vì đọc được ngay trước khi vẽ. chrome.storage phải chờ nên popup sẽ chớp màu cũ. */
const THEME_KEY = 'theme';

const systemQuery = () => window.matchMedia('(prefers-color-scheme: dark)');
const systemTheme = (): Theme => systemQuery().matches ? 'dark' : 'light';

function savedTheme(): Theme | undefined {
  const saved = localStorage.getItem(THEME_KEY);
  return saved === 'light' || saved === 'dark' ? saved : undefined;
}

/** Không có lựa chọn riêng thì bỏ data-theme, CSS tự theo hệ điều hành. */
export function applySavedTheme(): void {
  const saved = savedTheme();
  if (saved) document.documentElement.dataset.theme = saved;
  else delete document.documentElement.dataset.theme;
}

export function useTheme(): { theme: Theme; toggleTheme: () => void } {
  const [theme, setTheme] = useState<Theme>(() => savedTheme() ?? systemTheme());

  useEffect(() => {
    const query = systemQuery();
    const follow = () => setTheme(savedTheme() ?? systemTheme());
    query.addEventListener('change', follow);
    return () => query.removeEventListener('change', follow);
  }, []);

  const toggleTheme = () => {
    const next = theme === 'dark' ? 'light' : 'dark';
    // Chọn lại đúng nền của hệ điều hành thì quay về chế độ tự theo hệ điều hành.
    if (next === systemTheme()) localStorage.removeItem(THEME_KEY);
    else localStorage.setItem(THEME_KEY, next);
    applySavedTheme();
    setTheme(next);
  };

  return { theme, toggleTheme };
}
