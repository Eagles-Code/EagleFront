const MINUTES_PER_HOUR = 60;
const MAX_HOURS_PER_DAY = 24;
const MAX_MINUTES_PER_DAY = MAX_HOURS_PER_DAY * MINUTES_PER_HOUR;

/** Round decimal hours to the nearest whole minute (API still stores hours). */
export function roundHoursToNearestMinute(hours: number): number {
  if (!Number.isFinite(hours) || hours <= 0) {
    return 0;
  }
  const minutes = Math.round(hours * MINUTES_PER_HOUR);
  if (minutes <= 0) {
    return 1 / MINUTES_PER_HOUR;
  }
  return Math.min(MAX_HOURS_PER_DAY, minutes / MINUTES_PER_HOUR);
}

/** Convert elapsed milliseconds to hours rounded to the nearest minute. */
export function msToMinuteRoundedHours(ms: number): number {
  if (!Number.isFinite(ms) || ms <= 0) {
    return 0;
  }
  const minutes = Math.round(ms / 60_000);
  if (minutes <= 0) {
    return 1 / MINUTES_PER_HOUR;
  }
  return Math.min(MAX_HOURS_PER_DAY, minutes / MINUTES_PER_HOUR);
}

/** Format decimal hours for display with minute precision (e.g. 1.5 → "1:30"). */
export function formatHoursAsHhMm(hours: number, locale = 'en'): string {
  if (!Number.isFinite(hours) || hours <= 0) {
    return '0:00';
  }
  const totalMinutes = Math.round(hours * MINUTES_PER_HOUR);
  const h = Math.floor(totalMinutes / MINUTES_PER_HOUR);
  const m = totalMinutes % MINUTES_PER_HOUR;
  return `${h}:${String(m).padStart(2, '0')}`;
}
