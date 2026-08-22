import type { GeneralLedgerRowDto } from '../../../core/models/account.model';
import type {
  ProjectBudgetLineListItemDto,
  ProjectSubcontractListItemDto,
  ProjectSubcontractValuationListItemDto,
  ProjectTimesheetDetailDto,
} from '../../../core/models/project.model';
import { DocumentStatus } from '../../../core/purchases/purchase-invoice.model';
import type { PurchaseOrderListItemDto } from '../../../core/purchases/purchase-order.model';

export type BudgetSourceKind = 'labor' | 'subcontract' | 'procurement' | 'general';

export interface BudgetSourceTransaction {
  id: string;
  typeKey: string;
  icon: string;
  reference: string;
  date: string;
  counterparty: string;
  amount: number;
  flow: 'actual' | 'committed';
}

export interface BudgetSourceContext {
  lang: 'ar' | 'en';
  timesheets: ProjectTimesheetDetailDto[];
  valuations: ProjectSubcontractValuationListItemDto[];
  agreements: ProjectSubcontractListItemDto[];
  glRows: GeneralLedgerRowDto[];
  purchaseOrders: PurchaseOrderListItemDto[];
}

const OPEN_PO_STATUSES = new Set<number>([
  DocumentStatus.Draft,
  DocumentStatus.PendingApproval,
  DocumentStatus.Approved,
]);

export function resolveCategorySourceKind(code: string): BudgetSourceKind {
  const normalized = code.trim().toUpperCase();
  if (normalized === 'LABOR' || normalized.startsWith('LABOR') || normalized === 'LAB') {
    return 'labor';
  }
  if (normalized === 'SUBCONTRACT' || normalized.includes('SUBCON')) {
    return 'subcontract';
  }
  if (
    normalized === 'MATERIALS' ||
    normalized.includes('MATERIAL') ||
    normalized === 'EQUIPMENT' ||
    normalized.includes('EQUIP')
  ) {
    return 'procurement';
  }
  return 'general';
}

function timesheetCost(entry: ProjectTimesheetDetailDto): number {
  return (entry.hours + entry.overtimeHours) * entry.costRate;
}

function agreementSupplierName(
  agreementPublicId: string,
  agreements: ProjectSubcontractListItemDto[],
  lang: 'ar' | 'en',
): string {
  const agreement = agreements.find((item) => item.publicId === agreementPublicId);
  if (!agreement) {
    return '—';
  }
  return lang === 'ar' ? agreement.supplierNameAr : agreement.supplierNameEn;
}

function supplierName(order: PurchaseOrderListItemDto, lang: 'ar' | 'en'): string {
  return lang === 'ar' ? order.supplierNameAr : order.supplierNameEn;
}

function accountName(row: GeneralLedgerRowDto, lang: 'ar' | 'en'): string {
  return lang === 'ar' ? row.accountNameAr : row.accountNameEn;
}

function plannedShare(
  line: ProjectBudgetLineListItemDto,
  lines: ProjectBudgetLineListItemDto[],
  kind: BudgetSourceKind,
): number {
  const peers = lines.filter((item) => resolveCategorySourceKind(item.costCategoryCode) === kind);
  if (peers.length === 0) {
    return 0;
  }
  const totalPlanned = peers.reduce((sum, item) => sum + item.plannedAmount, 0);
  if (totalPlanned <= 0) {
    return 1 / peers.length;
  }
  return line.plannedAmount / totalPlanned;
}

function mapTimesheetSources(timesheets: ProjectTimesheetDetailDto[]): BudgetSourceTransaction[] {
  return timesheets.map((entry) => ({
    id: `ts-${entry.publicId}`,
    typeKey: 'budgetVsActualReport.sourceTypeTimesheet',
    icon: 'payments',
    reference: entry.activity?.trim() || entry.publicId.slice(0, 8).toUpperCase(),
    date: entry.workDate,
    counterparty: entry.activity?.trim() || '—',
    amount: timesheetCost(entry),
    flow: 'actual',
  }));
}

function mapValuationSources(
  valuations: ProjectSubcontractValuationListItemDto[],
  agreements: ProjectSubcontractListItemDto[],
  lang: 'ar' | 'en',
): BudgetSourceTransaction[] {
  return valuations.flatMap((valuation) => {
    const supplier = agreementSupplierName(valuation.agreementPublicId, agreements, lang);
    const rows: BudgetSourceTransaction[] = [];
    if (valuation.status === DocumentStatus.Posted) {
      rows.push({
        id: `sv-posted-${valuation.publicId}`,
        typeKey: 'budgetVsActualReport.sourceTypeSubcontract',
        icon: 'description',
        reference: valuation.documentNo,
        date: valuation.valuationDate,
        counterparty: supplier,
        amount: valuation.netAmount,
        flow: 'actual',
      });
    } else if (valuation.status === DocumentStatus.Approved) {
      rows.push({
        id: `sv-committed-${valuation.publicId}`,
        typeKey: 'budgetVsActualReport.sourceTypeSubcontract',
        icon: 'description',
        reference: valuation.documentNo,
        date: valuation.valuationDate,
        counterparty: supplier,
        amount: valuation.netAmount,
        flow: 'committed',
      });
    }
    return rows;
  });
}

function mapPurchaseOrderSources(orders: PurchaseOrderListItemDto[], lang: 'ar' | 'en'): BudgetSourceTransaction[] {
  return orders
    .filter((order) => OPEN_PO_STATUSES.has(order.status))
    .map((order) => ({
      id: `po-${order.publicId}`,
      typeKey: 'budgetVsActualReport.sourceTypePurchaseOrder',
      icon: 'shopping_cart',
      reference: order.documentNo,
      date: order.orderDate,
      counterparty: supplierName(order, lang),
      amount: order.netTotal,
      flow: 'committed',
    }));
}

function mapGeneralLedgerSources(
  glRows: GeneralLedgerRowDto[],
  share: number,
  lang: 'ar' | 'en',
): BudgetSourceTransaction[] {
  if (share <= 0) {
    return [];
  }
  return glRows
    .map((row) => ({
      row,
      net: row.debit - row.credit,
    }))
    .filter(({ net }) => net > 0)
    .map(({ row, net }) => ({
      id: `gl-${row.journalEntryPublicId}-${row.accountCode}`,
      typeKey: 'budgetVsActualReport.sourceTypeJournal',
      icon: 'receipt_long',
      reference: row.documentNo,
      date: row.entryDate,
      counterparty: accountName(row, lang),
      amount: Math.round(net * share * 100) / 100,
      flow: 'actual' as const,
    }))
    .filter((item) => item.amount > 0);
}

export function resolveSourcesForBudgetLine(
  line: ProjectBudgetLineListItemDto,
  lines: ProjectBudgetLineListItemDto[],
  ctx: BudgetSourceContext,
): BudgetSourceTransaction[] {
  const kind = resolveCategorySourceKind(line.costCategoryCode);
  switch (kind) {
    case 'labor':
      return mapTimesheetSources(ctx.timesheets);
    case 'subcontract':
      return mapValuationSources(ctx.valuations, ctx.agreements, ctx.lang);
    case 'procurement': {
      const share = plannedShare(line, lines, 'procurement');
      const orders = mapPurchaseOrderSources(ctx.purchaseOrders, ctx.lang).map((item) => ({
        ...item,
        amount: Math.round(item.amount * share * 100) / 100,
      }));
      return [...orders, ...mapGeneralLedgerSources(ctx.glRows, share, ctx.lang)];
    }
    default: {
      const share = plannedShare(line, lines, 'general');
      return mapGeneralLedgerSources(ctx.glRows, share, ctx.lang);
    }
  }
}

export function buildSourceDetailsByLineId(
  lines: ProjectBudgetLineListItemDto[],
  ctx: BudgetSourceContext,
): Record<string, BudgetSourceTransaction[]> {
  const map: Record<string, BudgetSourceTransaction[]> = {};
  for (const line of lines) {
    const items = resolveSourcesForBudgetLine(line, lines, ctx).sort((a, b) => b.date.localeCompare(a.date));
    map[line.publicId] = items;
  }
  return map;
}

export function buildMonthlyActualMap(
  buckets: { key: string }[],
  timesheets: ProjectTimesheetDetailDto[],
  valuations: ProjectSubcontractValuationListItemDto[],
  glRows: GeneralLedgerRowDto[],
): Record<string, number> {
  const map: Record<string, number> = {};
  for (const bucket of buckets) {
    map[bucket.key] = 0;
  }

  for (const entry of timesheets) {
    const key = entry.workDate.slice(0, 7);
    if (key in map) {
      map[key] = (map[key] ?? 0) + timesheetCost(entry);
    }
  }

  for (const valuation of valuations) {
    if (valuation.status !== DocumentStatus.Posted) {
      continue;
    }
    const key = valuation.valuationDate.slice(0, 7);
    if (key in map) {
      map[key] = (map[key] ?? 0) + valuation.netAmount;
    }
  }

  for (const row of glRows) {
    const net = row.debit - row.credit;
    if (net <= 0) {
      continue;
    }
    const key = row.entryDate.slice(0, 7);
    if (!(key in map)) {
      continue;
    }
    const laborAndSub = map[key] ?? 0;
    map[key] = laborAndSub + Math.max(0, net - laborAndSub);
  }

  return map;
}

export function glDateRangeForBuckets(buckets: { key: string }[]): { from: string; to: string } {
  const firstKey = buckets[0]?.key ?? '';
  const lastKey = buckets[buckets.length - 1]?.key ?? firstKey;
  const [fromYear, fromMonth] = firstKey.split('-').map(Number);
  const [toYear, toMonth] = lastKey.split('-').map(Number);
  const from = `${String(fromYear).padStart(4, '0')}-${String(fromMonth).padStart(2, '0')}-01`;
  const lastDay = new Date(toYear, toMonth, 0).getDate();
  const to = `${String(toYear).padStart(4, '0')}-${String(toMonth).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;
  return { from, to };
}
