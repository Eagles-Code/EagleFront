import type { AccountChartRowDto, TrialBalanceRowDto } from '../../core/models/account.model';
import type { CodeLookupItem } from '../../core/models/code-lookup.model';
import type { AccountTreeNode } from '../accounts/account-tree.util';
import { accountDisplayName, buildAccountTree } from '../accounts/account-tree.util';
import { resolveAccountCurrencyCode } from './report-currency.util';

export interface TrialBalanceDisplayRow {
  accountPublicId: string;
  code: string;
  name: string;
  depth: number;
  isLeaf: boolean;
  hasChildren: boolean;
  totalDebit: number;
  totalCredit: number;
  netBalance: number;
  /** Account currency when set; otherwise user/org default applied at format time. */
  currencyCode: string | null;
}

function balanceMap(rows: TrialBalanceRowDto[]): Map<string, TrialBalanceRowDto> {
  const map = new Map<string, TrialBalanceRowDto>();
  for (const row of rows) {
    map.set(row.accountPublicId, row);
  }
  return map;
}

function rollupNode(
  node: AccountTreeNode,
  balances: Map<string, TrialBalanceRowDto>,
  lang: string,
  chartById: ReadonlyMap<string, AccountChartRowDto>,
  lookupByKey: ReadonlyMap<string, CodeLookupItem>,
  fallbackCurrency: string | null,
): TrialBalanceDisplayRow {
  let totalDebit = 0;
  let totalCredit = 0;
  let netBalance = 0;
  if (node.children.length) {
    for (const child of node.children) {
      const rolled = rollupNode(child, balances, lang, chartById, lookupByKey, fallbackCurrency);
      totalDebit += rolled.totalDebit;
      totalCredit += rolled.totalCredit;
      netBalance += rolled.netBalance;
    }
  } else {
    const row = balances.get(node.item.publicId);
    if (row) {
      totalDebit = row.totalDebit;
      totalCredit = row.totalCredit;
      netBalance = row.netBalance;
    }
  }
  const hasChildren = node.children.length > 0;
  return {
    accountPublicId: node.item.publicId,
    code: node.item.code,
    name: accountDisplayName(node.item, lang),
    depth: node.depth,
    isLeaf: node.item.isLeaf,
    hasChildren,
    totalDebit,
    totalCredit,
    netBalance,
    currencyCode: hasChildren
      ? null
      : resolveAccountCurrencyCode(node.item, lookupByKey, fallbackCurrency),
  };
}

export function buildHierarchicalTrialBalanceRows(
  chart: AccountChartRowDto[],
  trialRows: TrialBalanceRowDto[],
  lang: string,
  showZero: boolean,
  lookupByKey: ReadonlyMap<string, CodeLookupItem>,
  fallbackCurrency: string | null,
): TrialBalanceDisplayRow[] {
  const balances = balanceMap(trialRows);
  const chartById = new Map(chart.map((c) => [c.publicId, c]));
  const roots = buildAccountTree(chart);
  const out: TrialBalanceDisplayRow[] = [];

  const walk = (nodes: AccountTreeNode[]): void => {
    for (const node of nodes) {
      const row = rollupNode(node, balances, lang, chartById, lookupByKey, fallbackCurrency);
      const isZero =
        row.totalDebit === 0 && row.totalCredit === 0 && row.netBalance === 0;
      if (showZero || !isZero || row.hasChildren) {
        out.push(row);
      }
      if (node.children.length) {
        walk(node.children);
      }
    }
  };
  walk(roots);
  return out;
}

export function buildFlatTrialBalanceRows(
  trialRows: TrialBalanceRowDto[],
  chartById: ReadonlyMap<string, AccountChartRowDto>,
  lang: string,
  showZero: boolean,
  lookupByKey: ReadonlyMap<string, CodeLookupItem>,
  fallbackCurrency: string | null,
): TrialBalanceDisplayRow[] {
  return trialRows
    .map((row) => ({
      accountPublicId: row.accountPublicId,
      code: row.accountCode,
      name: lang === 'ar' ? row.accountNameAr || row.accountNameEn : row.accountNameEn || row.accountNameAr,
      depth: 0,
      isLeaf: true,
      hasChildren: false,
      totalDebit: row.totalDebit,
      totalCredit: row.totalCredit,
      netBalance: row.netBalance,
      currencyCode: resolveAccountCurrencyCode(
        chartById.get(row.accountPublicId),
        lookupByKey,
        fallbackCurrency,
      ),
    }))
    .filter((row) => showZero || row.totalDebit !== 0 || row.totalCredit !== 0 || row.netBalance !== 0)
    .sort((a, b) => a.code.localeCompare(b.code, undefined, { numeric: true }));
}

export function trialBalanceGrandTotals(rows: TrialBalanceDisplayRow[]): {
  totalDebit: number;
  totalCredit: number;
} {
  const leafRows = rows.filter((r) => !r.hasChildren);
  const source = leafRows.length ? leafRows : rows;
  return source.reduce(
    (acc, row) => ({
      totalDebit: acc.totalDebit + row.totalDebit,
      totalCredit: acc.totalCredit + row.totalCredit,
    }),
    { totalDebit: 0, totalCredit: 0 },
  );
}
