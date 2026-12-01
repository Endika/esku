import {
  chromeColor,
  preferenceFromStored,
  resolveTheme,
  type ThemePreference,
} from '@presentation/theme';

const KEY = 'esku:theme';

const systemLight = window.matchMedia('(prefers-color-scheme: light)');

export function readThemePreference(): ThemePreference {
  try {
    return preferenceFromStored(localStorage.getItem(KEY));
  } catch {
    // Storage blocked: the system's scheme still works.
    return 'system';
  }
}

export function applyThemePreference(preference: ThemePreference): void {
  const theme = resolveTheme(preference, systemLight.matches);
  document.documentElement.dataset.theme = theme;
  for (const meta of document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')) {
    meta.content = chromeColor(preference, theme, meta.getAttribute('media'));
  }
  try {
    if (preference === 'system') localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, preference);
  } catch {
    // Not remembered, but applied for this visit.
  }
}

export function followSystemTheme(current: () => ThemePreference): void {
  systemLight.addEventListener('change', () => {
    if (current() === 'system') applyThemePreference('system');
  });
}
