import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { applySavedTheme, useTheme } from './theme';

const system = { matches: false, listeners: new Set<() => void>() };
const setSystem = (dark: boolean) => act(() => { system.matches = dark; system.listeners.forEach((listener) => listener()); });
const chosen = () => document.documentElement.dataset.theme;

beforeEach(() => {
  localStorage.clear();
  system.matches = false;
  system.listeners.clear();
  applySavedTheme();
  vi.stubGlobal('matchMedia', () => ({
    get matches() { return system.matches; },
    addEventListener: (_: string, listener: () => void) => system.listeners.add(listener),
    removeEventListener: (_: string, listener: () => void) => system.listeners.delete(listener),
  }));
});

describe('theme', () => {
  it('follows the system until the user picks a theme', () => {
    const { result } = renderHook(useTheme);
    expect(result.current.theme).toBe('light');
    setSystem(true);
    expect(result.current.theme).toBe('dark');
    expect(chosen()).toBeUndefined();
  });

  it('keeps the picked theme when the popup opens again and the system changes', () => {
    act(renderHook(useTheme).result.current.toggleTheme);
    expect(chosen()).toBe('dark');
    delete document.documentElement.dataset.theme;
    applySavedTheme();
    expect(chosen()).toBe('dark');
    const { result } = renderHook(useTheme);
    setSystem(true);
    setSystem(false);
    expect(result.current.theme).toBe('dark');
  });

  it('goes back to following the system when the pick matches it', () => {
    const { result } = renderHook(useTheme);
    act(() => result.current.toggleTheme());
    act(() => result.current.toggleTheme());
    expect(result.current.theme).toBe('light');
    expect(chosen()).toBeUndefined();
    setSystem(true);
    expect(result.current.theme).toBe('dark');
  });

  it('ignores a value it does not know', () => {
    localStorage.setItem('theme', 'blue');
    applySavedTheme();
    expect(chosen()).toBeUndefined();
  });
});
