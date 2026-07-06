import type { I18nService } from '../../core/i18n/i18n.service';
import { formatReportMoney } from '../../core/currency/currency.util';
import { FixedAssetStatus, type FixedAssetStatusValue } from '../../core/fixed-assets/fixed-asset.model';
import { DepreciationMethod, type DepreciationMethodValue } from '../../core/fixed-assets/asset-category.model';

export type FixedAssetStatusFilter = 'all' | FixedAssetStatusValue;

export const FIXED_ASSET_STATUS_FILTERS: readonly FixedAssetStatusFilter[] = [
  'all',
  FixedAssetStatus.Draft,
  FixedAssetStatus.Active,
  FixedAssetStatus.UnderMaintenance,
  FixedAssetStatus.FullyDepreciated,
  FixedAssetStatus.Disposed,
];

export function fixedAssetStatusFilterKey(filter: FixedAssetStatusFilter): string {
  if (filter === 'all') return 'fixedAssets.status.all';
  return fixedAssetStatusLabelKey(filter);
}

/** Normalizes API status strings (`Active`) and numeric enums (`2`) to a canonical name. */
export function normalizeFixedAssetStatus(status: FixedAssetStatusValue | string | number): string {
  const key = String(status).trim();
  const map: Record<string, string> = {
    [FixedAssetStatus.Draft]: 'Draft',
    [FixedAssetStatus.Active]: 'Active',
    [FixedAssetStatus.UnderMaintenance]: 'UnderMaintenance',
    [FixedAssetStatus.Disposed]: 'Disposed',
    [FixedAssetStatus.FullyDepreciated]: 'FullyDepreciated',
    Draft: 'Draft',
    Active: 'Active',
    UnderMaintenance: 'UnderMaintenance',
    Disposed: 'Disposed',
    FullyDepreciated: 'FullyDepreciated',
  };
  if (key in map) return map[key];
  const byLower: Record<string, string> = {
    draft: 'Draft',
    active: 'Active',
    undermaintenance: 'UnderMaintenance',
    disposed: 'Disposed',
    fullydepreciated: 'FullyDepreciated',
  };
  return byLower[key.toLowerCase()] ?? key;
}

export function fixedAssetStatusMatches(
  rowStatus: FixedAssetStatusValue | string | number,
  filter: FixedAssetStatusFilter,
): boolean {
  if (filter === 'all') return true;
  return normalizeFixedAssetStatus(rowStatus) === normalizeFixedAssetStatus(filter);
}

export function fixedAssetStatusLabelKey(status: FixedAssetStatusValue | string): string {
  const map: Record<string, string> = {
    [FixedAssetStatus.Draft]: 'fixedAssets.status.draft',
    [FixedAssetStatus.Active]: 'fixedAssets.status.active',
    [FixedAssetStatus.UnderMaintenance]: 'fixedAssets.status.underMaintenance',
    [FixedAssetStatus.Disposed]: 'fixedAssets.status.disposed',
    [FixedAssetStatus.FullyDepreciated]: 'fixedAssets.status.fullyDepreciated',
    Draft: 'fixedAssets.status.draft',
    Active: 'fixedAssets.status.active',
    UnderMaintenance: 'fixedAssets.status.underMaintenance',
    Disposed: 'fixedAssets.status.disposed',
    FullyDepreciated: 'fixedAssets.status.fullyDepreciated',
  };
  return map[String(status)] ?? 'fixedAssets.status.unknown';
}

export function fixedAssetStatusBadgeClass(status: FixedAssetStatusValue | string): string {
  const map: Record<string, string> = {
    [FixedAssetStatus.Draft]: 'fa-badge fa-badge--draft',
    [FixedAssetStatus.Active]: 'fa-badge fa-badge--active',
    [FixedAssetStatus.UnderMaintenance]: 'fa-badge fa-badge--maintenance',
    [FixedAssetStatus.Disposed]: 'fa-badge fa-badge--disposed',
    [FixedAssetStatus.FullyDepreciated]: 'fa-badge fa-badge--depreciated',
    Draft: 'fa-badge fa-badge--draft',
    Active: 'fa-badge fa-badge--active',
    UnderMaintenance: 'fa-badge fa-badge--maintenance',
    Disposed: 'fa-badge fa-badge--disposed',
    FullyDepreciated: 'fa-badge fa-badge--depreciated',
  };
  return map[String(status)] ?? 'fa-badge';
}

export function depreciationMethodLabelKey(method: DepreciationMethodValue | string): string {
  const map: Record<string, string> = {
    [DepreciationMethod.StraightLine]: 'fixedAssets.depreciationMethod.straightLine',
    [DepreciationMethod.DecliningBalance]: 'fixedAssets.depreciationMethod.decliningBalance',
    StraightLine: 'fixedAssets.depreciationMethod.straightLine',
    DecliningBalance: 'fixedAssets.depreciationMethod.decliningBalance',
  };
  return map[String(method)] ?? 'fixedAssets.depreciationMethod.unknown';
}

export function canEditFixedAsset(status: FixedAssetStatusValue | string): boolean {
  return status === FixedAssetStatus.Draft || status === 'Draft' || status === FixedAssetStatus.Active || status === 'Active';
}

export function canActivateFixedAsset(status: FixedAssetStatusValue | string): boolean {
  return status === FixedAssetStatus.Draft || status === 'Draft';
}

export function canTransferFixedAsset(status: FixedAssetStatusValue | string): boolean {
  return status === FixedAssetStatus.Active || status === 'Active' || status === FixedAssetStatus.UnderMaintenance || status === 'UnderMaintenance';
}

export function canDisposeFixedAsset(status: FixedAssetStatusValue | string): boolean {
  return (
    status === FixedAssetStatus.Active ||
    status === 'Active' ||
    status === FixedAssetStatus.UnderMaintenance ||
    status === 'UnderMaintenance' ||
    status === FixedAssetStatus.FullyDepreciated ||
    status === 'FullyDepreciated'
  );
}

export function needsAcquisitionJournalPosting(
  status: FixedAssetStatusValue | string,
  purchaseInvoicePublicId: string | null | undefined,
  journalEntries: { entryType: string }[] | null | undefined,
): boolean {
  if (status === FixedAssetStatus.Draft || status === 'Draft') return false;
  if (status === FixedAssetStatus.Disposed || status === 'Disposed') return false;
  if (purchaseInvoicePublicId) return false;
  const entries = journalEntries ?? [];
  return !entries.some((e) => e.entryType === 'Acquisition');
}

export function localizedName(
  i18n: I18nService,
  nameAr: string | null | undefined,
  nameEn: string | null | undefined,
): string {
  const ar = nameAr?.trim();
  const en = nameEn?.trim();
  if (i18n.lang() === 'en') return en || ar || '—';
  return ar || en || '—';
}

export function formatFixedAssetDate(i18n: I18nService, dateLike: string | null | undefined): string {
  if (!dateLike) return '—';
  const d = new Date(dateLike);
  if (Number.isNaN(d.getTime())) return dateLike;
  const locale = i18n.lang() === 'ar' ? 'ar-EG' : 'en-US';
  return d.toLocaleDateString(locale, { year: 'numeric', month: '2-digit', day: '2-digit' });
}

export function formatFixedAssetCurrency(
  i18n: I18nService,
  value: number | null | undefined,
  currencyCode?: string | null,
): string {
  if (value === null || value === undefined) return '—';
  return formatReportMoney(value, i18n.lang(), currencyCode);
}

export function assetCategoryIcon(row: { code: string; nameAr: string; nameEn: string }): string {
  const text = `${row.code} ${row.nameAr} ${row.nameEn}`.toLowerCase();
  if (/building|مباني|منش|apartment|عقار|land|أرض/.test(text)) return 'apartment';
  if (/machine|equipment|آلات|معدات|manufacturing|صناع/.test(text)) return 'precision_manufacturing';
  if (/vehicle|transport|نقل|سيار|شاحن|shipping|truck|car|كامري|تويوتا/.test(text)) return 'directions_car';
  if (/computer|software|حاسب|برمج|it|tech|desktop|laptop|macbook/.test(text)) return 'laptop_mac';
  if (/furniture|office|أثاث|مكتب|chair|مفروش|كراس/.test(text)) return 'chair';
  if (/print|printer|طابع|مكتبي/.test(text)) return 'print';
  if (/tool|أدوات|device|جهاز/.test(text)) return 'handyman';
  return 'category';
}

export function fixedAssetIcon(row: {
  nameAr: string;
  nameEn: string;
  categoryNameAr?: string;
  categoryNameEn?: string;
}): string {
  const text = `${row.nameAr} ${row.nameEn} ${row.categoryNameAr ?? ''} ${row.categoryNameEn ?? ''}`.toLowerCase();
  if (/vehicle|transport|نقل|سيار|car|كامري|تويوتا/.test(text)) return 'directions_car';
  if (/computer|laptop|macbook|حاسب|لاب/.test(text)) return 'laptop_mac';
  if (/print|printer|طابع|hp/.test(text)) return 'print';
  if (/chair|furniture|أثاث|كراس|مكتب/.test(text)) return 'chair';
  if (/building|مباني|apartment/.test(text)) return 'apartment';
  if (/machine|equipment|آلات|معدات/.test(text)) return 'precision_manufacturing';
  return 'inventory_2';
}

export function personInitials(name: string | null | undefined): string {
  const parts = (name ?? '').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '—';
  if (parts.length === 1) return parts[0].slice(0, 2);
  return `${parts[0][0] ?? ''}${parts[1][0] ?? ''}`;
}

export function usefulLifeYearsFromMonths(months: number): string {
  if (!months || months <= 0) return '—';
  const years = months / 12;
  return Number.isInteger(years) ? String(years) : years.toFixed(1);
}

export function depreciationMethodWithYears(
  i18n: I18nService,
  method: DepreciationMethodValue | string,
  usefulLifeMonths: number,
): string {
  const methodLabel = i18n.translate(depreciationMethodLabelKey(method));
  const years = usefulLifeYearsFromMonths(usefulLifeMonths);
  if (years === '—') return methodLabel;
  return `${methodLabel} (${years} ${i18n.translate('fixedAssets.assetDetail.yearsSuffix')})`;
}

export function assetJournalEntryTypeLabelKey(entryType: string): string {
  const map: Record<string, string> = {
    Acquisition: 'fixedAssets.assetDetail.journalTypeAcquisition',
    Depreciation: 'fixedAssets.assetDetail.journalTypeDepreciation',
  };
  return map[entryType] ?? 'fixedAssets.assetDetail.journalTypeOther';
}

export function assetCategoryLookupLabel(
  item: { code: string; nameAr: string; nameEn: string },
  lang: string,
): string {
  const name = lang === 'en' ? item.nameEn || item.nameAr : item.nameAr || item.nameEn;
  return `${item.code} — ${name}`;
}
