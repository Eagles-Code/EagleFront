export type LocaleId = 'ar' | 'en';

/** Normalize API / browser language codes to supported UI locales. */
export function normalizeLocale(raw: string | null | undefined): LocaleId {
  if (!raw) {
    return 'ar';
  }
  const lower = raw.trim().toLowerCase();
  if (lower.startsWith('en')) {
    return 'en';
  }
  return 'ar';
}
