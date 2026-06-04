import type { ValidatorFn } from '@angular/forms';
import type { CodeLookupItem } from '../models/code-lookup.model';
import type { ProductDetailDto } from '../models/product.model';
import type { UnitLookupItem } from '../models/unit.model';
import { normalizeGuidString } from '../organizations/organization-dto-normalize';

/** Accepts 0+; treats empty/invalid input as missing (required). */
export function requiredNonNegativePriceValidator(): ValidatorFn {
  return (control) => {
    const parsed = parsePriceValue(control.value);
    if (parsed === null) {
      return { required: true };
    }
    if (parsed < 0) {
      return { min: { min: 0, actual: parsed } };
    }
    return null;
  };
}

export function parsePriceValue(value: unknown): number | null {
  if (value === null || value === undefined) {
    return null;
  }
  if (typeof value === 'string' && value.trim() === '') {
    return null;
  }
  const n = typeof value === 'number' ? value : Number(String(value).replace(/,/g, '').trim());
  if (!Number.isFinite(n)) {
    return null;
  }
  return n;
}

/** Ensures product currency appears in lookup (API may omit inactive currencies). */
export function mergeProductCurrencyLookup(
  lookup: readonly CodeLookupItem[],
  currencyPublicId: string | null | undefined,
): CodeLookupItem[] {
  const id = normalizeGuidString(currencyPublicId?.trim());
  if (!id) {
    return [...lookup];
  }
  if (lookup.some((c) => normalizeGuidString(c.publicId) === id)) {
    return [...lookup];
  }
  return [{ publicId: id, code: '—', nameAr: '—', nameEn: '—' }, ...lookup];
}

/** Format a price for numeric input fields. */
export function formatPriceForInput(value: number): string {
  if (!Number.isFinite(value)) {
    return '';
  }
  return String(value);
}

/** Parse user input to a number or null when empty. */
export function parsePriceInput(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) {
    return null;
  }
  const n = Number(trimmed);
  return Number.isFinite(n) ? n : null;
}

/** Label for the product base unit from lookup list. */
export function resolveProductDefaultUnitLabel(
  detail: ProductDetailDto,
  units: readonly UnitLookupItem[],
  lang: string,
): string {
  const baseId = detail.baseUnitPublicId?.trim();
  if (!baseId) {
    return '—';
  }
  const u = units.find((x) => x.publicId === baseId);
  if (!u) {
    return baseId;
  }
  const ar = u.nameAr?.trim() ?? '';
  const en = u.nameEn?.trim() ?? '';
  const name = lang === 'ar' ? ar || en : en || ar;
  return name || u.code || baseId;
}
