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
