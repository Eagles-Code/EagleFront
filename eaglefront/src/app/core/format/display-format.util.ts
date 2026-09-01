/** Supported display date format keys from SystemSettings. */
export type DateFormatKey = 'yyyy-MM-dd' | 'dd/MM/yyyy' | 'MM/dd/yyyy';

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

export function normalizeDateFormatKey(value: string | null | undefined): DateFormatKey {
  const v = (value ?? '').trim();
  if (v === 'dd/MM/yyyy' || v === 'MM/dd/yyyy') {
    return v;
  }
  return 'yyyy-MM-dd';
}

export function isoDateToParts(iso: string): { y: number; m: number; d: number } | null {
  const m = ISO_DATE.exec(iso.trim().slice(0, 10));
  if (!m) {
    return null;
  }
  return { y: Number(m[1]), m: Number(m[2]), d: Number(m[3]) };
}

export function partsToIsoDate(y: number, m: number, d: number): string {
  return `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

export function formatIsoDate(iso: string | null | undefined, format: DateFormatKey): string {
  const parts = isoDateToParts(iso ?? '');
  if (!parts) {
    return iso?.trim() ? String(iso) : '';
  }
  const dd = String(parts.d).padStart(2, '0');
  const mm = String(parts.m).padStart(2, '0');
  const yyyy = String(parts.y);
  switch (format) {
    case 'dd/MM/yyyy':
      return `${dd}/${mm}/${yyyy}`;
    case 'MM/dd/yyyy':
      return `${mm}/${dd}/${yyyy}`;
    default:
      return `${yyyy}-${mm}-${dd}`;
  }
}

/** Parse user-typed or displayed date into ISO yyyy-MM-dd. */
export function parseDateInputToIso(text: string, format: DateFormatKey): string | null {
  const raw = text.trim();
  if (!raw) {
    return null;
  }

  const isoParts = isoDateToParts(raw);
  if (isoParts) {
    return partsToIsoDate(isoParts.y, isoParts.m, isoParts.d);
  }

  const sep = format === 'yyyy-MM-dd' ? '-' : '/';
  const segments = raw.split(sep).map((s) => s.trim());
  if (segments.length !== 3) {
    return null;
  }

  let y: number;
  let m: number;
  let d: number;

  if (format === 'yyyy-MM-dd') {
    [y, m, d] = segments.map(Number);
  } else if (format === 'dd/MM/yyyy') {
    [d, m, y] = segments.map(Number);
  } else {
    [m, d, y] = segments.map(Number);
  }

  if (!Number.isFinite(y) || !Number.isFinite(m) || !Number.isFinite(d)) {
    return null;
  }
  if (m < 1 || m > 12 || d < 1 || d > 31) {
    return null;
  }
  return partsToIsoDate(y, m, d);
}

export function decimalStep(decimalPlaces: number): string {
  if (decimalPlaces <= 0) {
    return '1';
  }
  return `0.${'0'.repeat(decimalPlaces - 1)}1`;
}

export function formatDecimalValue(value: number, decimalPlaces: number, lang: 'ar' | 'en'): string {
  const locale = lang === 'ar' ? 'ar-EG' : 'en-US';
  return new Intl.NumberFormat(locale, {
    minimumFractionDigits: decimalPlaces,
    maximumFractionDigits: decimalPlaces,
  }).format(value);
}

export function parseWeekStartsOn(value: string | number | null | undefined): number {
  if (typeof value === 'number' && value >= 0 && value <= 6) {
    return value;
  }
  const n = Number.parseInt(String(value ?? ''), 10);
  return Number.isFinite(n) && n >= 0 && n <= 6 ? n : 6;
}
