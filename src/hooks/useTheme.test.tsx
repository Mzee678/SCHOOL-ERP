import { act, renderHook } from '@testing-library/react';
import { getInitialTheme, useTheme } from './useTheme';

beforeEach(() => { localStorage.clear(); delete document.documentElement.dataset.theme; });

describe('useTheme', () => {
  it('falls back to light when nothing is saved', () => expect(getInitialTheme()).toBe('light'));
  it('uses the saved choice', () => { localStorage.setItem('bs-theme', 'dark'); expect(getInitialTheme()).toBe('dark'); });
  it('toggles, updates the page and remembers the choice', () => {
    const { result } = renderHook(() => useTheme());
    expect(document.documentElement.dataset.theme).toBe('light');
    act(() => result.current.toggle());
    expect(result.current.theme).toBe('dark');
    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(localStorage.getItem('bs-theme')).toBe('dark');
  });
});
