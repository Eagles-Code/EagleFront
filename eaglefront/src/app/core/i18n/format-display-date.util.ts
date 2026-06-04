import type { LocaleId } from './locale.util';

/** Long calendar date for UI (uses browser Intl; safe without Angular locale bundles). */
export function formatDisplayDate(iso: string | null | undefined, lang: LocaleId): string {
  if (!iso?.trim()) {
    return '—';
  }
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) {
    return iso;
  }
  return d.toLocaleDateString(lang === 'ar' ? 'ar-EG' : 'en-GB', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}
