import { HttpParams } from '@angular/common/http';

/** Build UTC range strings from local date inputs (YYYY-MM-DD). */
export function dateRangeToUtc(fromDate: string, toDate: string): {
  fromUtc: string | null;
  toUtc: string | null;
} {
  return {
    fromUtc: fromDate?.trim() ? `${fromDate.trim()}T00:00:00Z` : null,
    toUtc: toDate?.trim() ? `${toDate.trim()}T23:59:59Z` : null,
  };
}

/** Whether any date-range filter is actively applied. */
export function hasActiveDateFilter(fromDate: string, toDate: string): boolean {
  return Boolean(fromDate?.trim() || toDate?.trim());
}

type SummaryParamValue = string | number | boolean | null | undefined;

/** Append optional query params for summary endpoints (PascalCase API keys). */
export function appendSummaryParams(
  params: HttpParams,
  entries: Record<string, SummaryParamValue>,
): HttpParams {
  let next = params;
  for (const [key, value] of Object.entries(entries)) {
    if (value == null || value === '') continue;
    next = next.set(key, String(value));
  }
  return next;
}

/** Prefer summary total when loaded; falls back to filtered list count while summary loads. */
export function summaryCount(
  summaryTotal: number | null | undefined,
  filteredTotal: number,
  summaryLoaded: boolean,
): number {
  if (summaryLoaded && summaryTotal != null) return summaryTotal;
  return filteredTotal;
}
