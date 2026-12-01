import {
  chromeColor,
  nextThemePreference,
  preferenceFromStored,
  resolveTheme,
} from '@presentation/theme';
import { describe, expect, it } from 'vitest';

describe('theme', () => {
  it('cycles system, light, dark and back to system', () => {
    expect(nextThemePreference('system')).toBe('light');
    expect(nextThemePreference('light')).toBe('dark');
    expect(nextThemePreference('dark')).toBe('system');
  });

  it('trusts only a stored light or dark', () => {
    expect(preferenceFromStored('light')).toBe('light');
    expect(preferenceFromStored('dark')).toBe('dark');
    expect(preferenceFromStored('system')).toBe('system');
    expect(preferenceFromStored('sepia')).toBe('system');
    expect(preferenceFromStored(null)).toBe('system');
  });

  it('follows the system only until one is pinned', () => {
    expect(resolveTheme('system', true)).toBe('light');
    expect(resolveTheme('system', false)).toBe('dark');
    expect(resolveTheme('dark', true)).toBe('dark');
    expect(resolveTheme('light', false)).toBe('light');
  });

  it('paints each meta tag with its own scheme while following the system, and the pin otherwise', () => {
    expect(chromeColor('system', 'dark', '(prefers-color-scheme: light)')).toBe('#ffffff');
    expect(chromeColor('system', 'light', '(prefers-color-scheme: dark)')).toBe('#000000');
    expect(chromeColor('system', 'light', null)).toBe('#000000');
    expect(chromeColor('dark', 'dark', '(prefers-color-scheme: light)')).toBe('#000000');
    expect(chromeColor('light', 'light', '(prefers-color-scheme: dark)')).toBe('#ffffff');
  });
});
