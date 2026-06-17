/** API stores notification timestamps in UTC; legacy payloads may omit the Z suffix. */
function parseNotificationUtc(iso: string): Date {
  const trimmed = iso.trim();
  if (!trimmed) {
    return new Date(Number.NaN);
  }
  if (!/[zZ]$|[+-]\d{2}:\d{2}$/.test(trimmed)) {
    return new Date(`${trimmed}Z`);
  }
  return new Date(trimmed);
}

export function formatNotificationRelativeTime(
  iso: string,
  lang: 'ar' | 'en',
  now = Date.now(),
): string {
  const then = parseNotificationUtc(iso).getTime();
  if (!Number.isFinite(then)) {
    return '';
  }

  const diffSec = Math.max(0, Math.floor((now - then) / 1000));
  if (diffSec < 60) {
    return lang === 'ar' ? 'الآن' : 'Just now';
  }

  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) {
    return lang === 'ar'
      ? `منذ ${diffMin} ${diffMin === 1 ? 'دقيقة' : 'دقائق'}`
      : `${diffMin} minute${diffMin === 1 ? '' : 's'} ago`;
  }

  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) {
    return lang === 'ar'
      ? `منذ ${diffHr} ${diffHr === 1 ? 'ساعة' : 'ساعات'}`
      : `${diffHr} hour${diffHr === 1 ? '' : 's'} ago`;
  }

  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 7) {
    return lang === 'ar'
      ? `منذ ${diffDay} ${diffDay === 1 ? 'يوم' : 'أيام'}`
      : `${diffDay} day${diffDay === 1 ? '' : 's'} ago`;
  }

  return new Intl.DateTimeFormat(lang === 'ar' ? 'ar-EG' : 'en-GB', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(parseNotificationUtc(iso));
}

export function formatNotificationDateTime(iso: string, lang: 'ar' | 'en'): string {
  const then = parseNotificationUtc(iso).getTime();
  if (!Number.isFinite(then)) {
    return '—';
  }
  return new Intl.DateTimeFormat(lang === 'ar' ? 'ar-EG' : 'en-GB', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(parseNotificationUtc(iso));
}
