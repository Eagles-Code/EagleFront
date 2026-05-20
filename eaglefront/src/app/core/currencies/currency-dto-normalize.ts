import type { CurrencyDetailDto } from '../models/currency.model';

function str(o: Record<string, unknown>, ...keys: string[]): string {
  for (const k of keys) {
    const v = o[k];
    if (typeof v === 'string' && v.trim()) {
      return v.trim();
    }
  }
  return '';
}

function strNull(o: Record<string, unknown>, ...keys: string[]): string | null {
  const v = str(o, ...keys);
  return v || null;
}

function num(o: Record<string, unknown>, fallback: number, ...keys: string[]): number {
  for (const k of keys) {
    const v = o[k];
    if (typeof v === 'number' && Number.isFinite(v)) {
      return v;
    }
    if (typeof v === 'string' && v.trim() && !Number.isNaN(Number(v))) {
      return Number(v);
    }
  }
  return fallback;
}

function bool(o: Record<string, unknown>, fallback: boolean, ...keys: string[]): boolean {
  for (const k of keys) {
    const v = o[k];
    if (typeof v === 'boolean') {
      return v;
    }
    if (v === 'true' || v === 'True') {
      return true;
    }
    if (v === 'false' || v === 'False') {
      return false;
    }
  }
  return fallback;
}

export function normalizeCurrencyDetail(raw: unknown): CurrencyDetailDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    publicId: str(o, 'publicId', 'PublicId'),
    code: str(o, 'code', 'Code'),
    nameAr: str(o, 'nameAr', 'NameAr'),
    nameEn: str(o, 'nameEn', 'NameEn'),
    symbol: strNull(o, 'symbol', 'Symbol'),
    decimalPlaces: num(o, 2, 'decimalPlaces', 'DecimalPlaces'),
    isBaseCurrency: bool(o, false, 'isBaseCurrency', 'IsBaseCurrency'),
    isActive: bool(o, true, 'isActive', 'IsActive'),
  };
}
