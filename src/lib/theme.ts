import { useCallback, useSyncExternalStore } from 'react';

export type ThemePreference = 'light' | 'dark' | 'system';
export const THEME_STORAGE_KEY = 'theme';

const listeners = new Set<() => void>();
const media = typeof window !== 'undefined' ? window.matchMedia('(prefers-color-scheme: dark)') : null;

function readPreference(): ThemePreference {
  try {
    const v = localStorage.getItem(THEME_STORAGE_KEY);
    return v === 'light' || v === 'dark' ? v : 'system';
  } catch {
    return 'system';
  }
}

function resolve(pref: ThemePreference): 'light' | 'dark' {
  if (pref === 'system') return media?.matches ? 'dark' : 'light';
  return pref;
}

function apply(pref: ThemePreference) {
  document.documentElement.classList.toggle('dark', resolve(pref) === 'dark');
}

media?.addEventListener('change', () => {
  if (readPreference() === 'system') {
    apply('system');
    listeners.forEach((l) => l());
  }
});

export function setThemePreference(pref: ThemePreference) {
  try {
    if (pref === 'system') localStorage.removeItem(THEME_STORAGE_KEY);
    else localStorage.setItem(THEME_STORAGE_KEY, pref);
  } catch {
    // Storage unavailable: the choice lasts for this page only.
  }
  apply(pref);
  listeners.forEach((l) => l());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Current theme and a toggle. The initial class is set by the inline script in index.html. */
export function useTheme() {
  const preference = useSyncExternalStore(subscribe, readPreference, () => 'system' as ThemePreference);
  const resolved = useSyncExternalStore(subscribe, () => resolve(readPreference()), () => 'light' as const);
  const toggle = useCallback(() => setThemePreference(resolved === 'dark' ? 'light' : 'dark'), [resolved]);
  return { preference, resolved, setPreference: setThemePreference, toggle };
}
