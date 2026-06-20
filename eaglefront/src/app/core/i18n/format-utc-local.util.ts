import type { LocaleId } from './locale.util';

/** Matches backend `UtcDateTimeHelper.DefaultTimeZoneId` (IANA; DST-aware). */
export const DEFAULT_TIME_ZONE_ID = 'Africa/Cairo';

const HAS_TIME_ZONE_SUFFIX = /(?:[zZ]|[+-]\d{2}:\d{2})$/;

/** API timestamps are stored as UTC; unspecified Kind is treated as UTC on the server. */
export function parseApiUtcDateTime(raw: string | null | undefined): Date | null {
  if (!raw?.trim()) {
    return null;
  }
  const value = raw.trim();
  const normalized = HAS_TIME_ZONE_SUFFIX.test(value) ? value : `${value}Z`;
  const date = new Date(normalized);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function formatUtcInTimeZone(
  raw: string | null | undefined,
  lang: LocaleId,
  options: Intl.DateTimeFormatOptions,
  timeZoneId = DEFAULT_TIME_ZONE_ID,
): string {
  const date = parseApiUtcDateTime(raw);
  if (!date) {
    return '—';
  }
  const locale = lang === 'ar' ? 'ar-EG' : 'en-GB';
  return new Intl.DateTimeFormat(locale, { ...options, timeZone: timeZoneId }).format(date);
}

export function formatUtcLocalDate(
  raw: string | null | undefined,
  lang: LocaleId,
  timeZoneId = DEFAULT_TIME_ZONE_ID,
): string {
  return formatUtcInTimeZone(
    raw,
    lang,
    { year: 'numeric', month: '2-digit', day: '2-digit' },
    timeZoneId,
  );
}

export function formatUtcLocalTime(
  raw: string | null | undefined,
  lang: LocaleId,
  timeZoneId = DEFAULT_TIME_ZONE_ID,
): string {
  return formatUtcInTimeZone(
    raw,
    lang,
    { hour: '2-digit', minute: '2-digit', hour12: false },
    timeZoneId,
  );
}
