import type { LocaleId } from './locale.util';
import { formatIsoDate, type DateFormatKey } from '../format/display-format.util';

/** Calendar date for UI. Uses user dateFormat when provided; otherwise long month name. */
export function formatDisplayDate(
  iso: string | null | undefined,
  lang: LocaleId,
  dateFormat?: DateFormatKey,
): string {
  if (!iso?.trim()) {
    return '—';
  }

  if (dateFormat) {
    const formatted = formatIsoDate(iso, dateFormat);
    return formatted || iso;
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
