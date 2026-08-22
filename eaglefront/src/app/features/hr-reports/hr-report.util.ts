/** One tabular block inside an HR report page. */
export interface HrReportTableSection {
  titleKey: string;
  rows: Record<string, unknown>[];
}

const REPORT_ROW_LIST_KEYS = [
  'employees',
  'Employees',
  'byStatus',
  'ByStatus',
  'byLeaveType',
  'ByLeaveType',
  'runs',
  'Runs',
  'byItemType',
  'ByItemType',
  'byEmploymentStatus',
  'ByEmploymentStatus',
  'byDepartment',
  'ByDepartment',
  'lines',
  'Lines',
  'contracts',
  'Contracts',
  'departments',
  'Departments',
] as const;

function rowsFromArray(v: unknown): Record<string, unknown>[] {
  if (!Array.isArray(v)) {
    return [];
  }
  return v.map((row) => (row && typeof row === 'object' ? (row as Record<string, unknown>) : {}));
}

/** Extract first array found on report DTO for tabular display. */
export function extractHrReportRows(raw: unknown): Record<string, unknown>[] {
  if (!raw || typeof raw !== 'object') {
    return [];
  }
  const o = raw as Record<string, unknown>;
  for (const key of REPORT_ROW_LIST_KEYS) {
    const rows = rowsFromArray(o[key]);
    if (rows.length > 0) {
      return rows;
    }
  }
  return [];
}

/** Workforce summary exposes two arrays — show both tables. */
function extractWorkforceSections(raw: unknown): HrReportTableSection[] {
  if (!raw || typeof raw !== 'object') {
    return [];
  }
  const o = raw as Record<string, unknown>;
  const sections: HrReportTableSection[] = [];
  const byStatus = rowsFromArray(o['byEmploymentStatus'] ?? o['ByEmploymentStatus']);
  if (byStatus.length > 0) {
    sections.push({ titleKey: 'hrReports.sections.byEmploymentStatus', rows: byStatus });
  }
  const byDept = rowsFromArray(o['byDepartment'] ?? o['ByDepartment']);
  if (byDept.length > 0) {
    sections.push({ titleKey: 'hrReports.sections.byDepartment', rows: byDept });
  }
  return sections;
}

export function extractHrReportSections(raw: unknown, reportKey: string): HrReportTableSection[] {
  if (reportKey === 'workforce-summary') {
    return extractWorkforceSections(raw);
  }
  const rows = extractHrReportRows(raw);
  if (rows.length === 0) {
    return [];
  }
  return [{ titleKey: '', rows }];
}

export function hrReportColumnKeys(rows: Record<string, unknown>[]): string[] {
  const keys = new Set<string>();
  for (const row of rows.slice(0, 50)) {
    for (const k of Object.keys(row)) {
      keys.add(k);
    }
  }
  return [...keys].sort();
}

export function formatHrReportCell(value: unknown, lang: string): string {
  if (value === null || value === undefined) {
    return '—';
  }
  if (typeof value === 'number') {
    return new Intl.NumberFormat(lang === 'en' ? 'en-US' : 'ar-SA').format(value);
  }
  if (typeof value === 'boolean') {
    return value ? '✓' : '—';
  }
  return String(value);
}

const HR_NON_SUMMABLE_KEYS = new Set([
  'rate',
  'percent',
  'percentage',
  'utilizationpercent',
  'winrate',
  'balance',
  'closingbalance',
  'openingbalance',
]);

function normalizeHrKey(key: string): string {
  return key.replace(/[^a-z0-9]/gi, '').toLowerCase();
}

function isNumericHrColumn(key: string, rows: Record<string, unknown>[]): boolean {
  const normalized = normalizeHrKey(key);
  if (HR_NON_SUMMABLE_KEYS.has(normalized)) {
    return false;
  }
  let numericCount = 0;
  for (const row of rows.slice(0, 50)) {
    const value = row[key];
    if (typeof value === 'number' && Number.isFinite(value)) {
      numericCount++;
    }
  }
  return numericCount > 0;
}

export function computeHrColumnTotals(
  rows: Record<string, unknown>[],
  columns: string[],
): Record<string, number | null> {
  const totals: Record<string, number | null> = {};
  for (const col of columns) {
    if (!isNumericHrColumn(col, rows)) {
      totals[col] = null;
      continue;
    }
    let sum = 0;
    let hasValue = false;
    for (const row of rows) {
      const value = row[col];
      if (typeof value === 'number' && Number.isFinite(value)) {
        sum += value;
        hasValue = true;
      }
    }
    totals[col] = hasValue ? sum : null;
  }
  return totals;
}

export function hrSectionHasSummableFooter(
  rows: Record<string, unknown>[],
  columns: string[],
): boolean {
  if (rows.length === 0) {
    return false;
  }
  return Object.values(computeHrColumnTotals(rows, columns)).some((v) => v !== null);
}
