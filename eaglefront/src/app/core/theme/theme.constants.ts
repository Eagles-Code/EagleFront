export const THEME_STORAGE_KEY = 'eagle.ui.theme';

export type ThemeId = 'light' | 'dark';

export function normalizeTheme(raw: string | null | undefined): ThemeId {
  return raw === 'dark' ? 'dark' : 'light';
}
