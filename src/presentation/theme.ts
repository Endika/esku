/**
 * The colour scheme: the system's until the footnote's toggle pins one. index.html applies the
 * stored choice before first paint; this decides which one applies.
 */
export type ThemePreference = 'system' | 'light' | 'dark';
export type Theme = 'light' | 'dark';

const NEXT: Record<ThemePreference, ThemePreference> = {
  system: 'light',
  light: 'dark',
  dark: 'system',
};
/* The browser chrome matches the viewfinder's ground. */
const CHROME: Record<Theme, string> = { light: '#ffffff', dark: '#000000' };

export function preferenceFromStored(stored: string | null): ThemePreference {
  return stored === 'light' || stored === 'dark' ? stored : 'system';
}

export function nextThemePreference(preference: ThemePreference): ThemePreference {
  return NEXT[preference];
}

export function resolveTheme(preference: ThemePreference, systemIsLight: boolean): Theme {
  if (preference !== 'system') return preference;
  return systemIsLight ? 'light' : 'dark';
}

/** A meta tag written for one scheme keeps it while following the system; a pin overrides both. */
export function chromeColor(
  preference: ThemePreference,
  theme: Theme,
  metaMedia: string | null,
): string {
  const own: Theme = metaMedia?.includes('light') ? 'light' : 'dark';
  return CHROME[preference === 'system' ? own : theme];
}
