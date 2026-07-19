import {
  ProductionOrderStatus,
  type ProductionOrderListItemDto,
  type ProductionOrderStatusValue,
} from '../../core/manufacturing/production-order.model';

export type ProductionOrderStatusFilter =
  | 'all'
  | typeof ProductionOrderStatus.Draft
  | typeof ProductionOrderStatus.Confirmed
  | typeof ProductionOrderStatus.Released
  | typeof ProductionOrderStatus.InProgress
  | typeof ProductionOrderStatus.Completed
  | typeof ProductionOrderStatus.Closed
  | typeof ProductionOrderStatus.Cancelled;

export const PRODUCTION_ORDER_STATUS_FILTERS: ProductionOrderStatusFilter[] = [
  'all',
  ProductionOrderStatus.Draft,
  ProductionOrderStatus.Confirmed,
  ProductionOrderStatus.Released,
  ProductionOrderStatus.InProgress,
  ProductionOrderStatus.Completed,
  ProductionOrderStatus.Closed,
  ProductionOrderStatus.Cancelled,
];

export function productionOrderStatusLabelKey(status: ProductionOrderStatusValue): string {
  return `manufacturingProductionOrderManagement.status.${status}`;
}

export function productionOrderStatusBadgeClass(status: ProductionOrderStatusValue): string {
  switch (status) {
    case ProductionOrderStatus.Draft:
      return 'mpo-pill--draft';
    case ProductionOrderStatus.Confirmed:
      return 'mpo-pill--confirmed';
    case ProductionOrderStatus.Released:
      return 'mpo-pill--released';
    case ProductionOrderStatus.InProgress:
      return 'mpo-pill--in-progress';
    case ProductionOrderStatus.Completed:
      return 'mpo-pill--completed';
    case ProductionOrderStatus.Closed:
      return 'mpo-pill--closed';
    case ProductionOrderStatus.Cancelled:
      return 'mpo-pill--cancelled';
    default:
      return 'mpo-pill--unknown';
  }
}

export function productionOrderStatusFilterKey(filter: ProductionOrderStatusFilter): string {
  if (filter === 'all') {
    return 'manufacturingProductionOrderManagement.filterAll';
  }
  return productionOrderStatusLabelKey(filter);
}

export function canEditProductionOrder(status: ProductionOrderStatusValue): boolean {
  return status === ProductionOrderStatus.Draft || status === ProductionOrderStatus.Confirmed;
}

export function canConfirmProductionOrder(status: ProductionOrderStatusValue): boolean {
  return status === ProductionOrderStatus.Draft;
}

export function canReleaseProductionOrder(status: ProductionOrderStatusValue): boolean {
  return status === ProductionOrderStatus.Confirmed;
}

export function canCancelProductionOrder(status: ProductionOrderStatusValue): boolean {
  return (
    status === ProductionOrderStatus.Draft ||
    status === ProductionOrderStatus.Confirmed ||
    status === ProductionOrderStatus.Released ||
    status === ProductionOrderStatus.InProgress
  );
}

export function canIssueMaterial(status: ProductionOrderStatusValue): boolean {
  return status === ProductionOrderStatus.Released || status === ProductionOrderStatus.InProgress;
}

export function canReceiveProduction(status: ProductionOrderStatusValue): boolean {
  return canIssueMaterial(status);
}

export function canManageByProducts(status: ProductionOrderStatusValue): boolean {
  return status === ProductionOrderStatus.Confirmed;
}

export function remainingProductionQty(plannedQty: number, actualProducedQty: number): number {
  return Math.max(0, plannedQty - actualProducedQty);
}

export function productionOrderProductName(
  row: Pick<ProductionOrderListItemDto, 'productNameAr' | 'productNameEn' | 'productCode'>,
  lang: 'ar' | 'en',
): string {
  const name = lang === 'en' ? row.productNameEn : row.productNameAr;
  const displayName = name?.trim() || (lang === 'en' ? row.productNameAr : row.productNameEn)?.trim() || '—';
  return row.productCode?.trim() ? `${row.productCode} — ${displayName}` : displayName;
}

export function formatProductionOrderDate(
  dateLike: string | null | undefined,
  lang: 'ar' | 'en',
): string {
  if (!dateLike) {
    return '—';
  }
  const d = new Date(dateLike);
  if (Number.isNaN(d.getTime())) {
    return dateLike;
  }
  const locale = lang === 'ar' ? 'ar-EG' : 'en-US';
  return d.toLocaleDateString(locale, { year: 'numeric', month: '2-digit', day: '2-digit' });
}
