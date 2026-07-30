import type {
  DashboardChartBarDto,
  DashboardChartDto,
  DashboardDto,
  DashboardKpiCardDto,
  DashboardSectionDto,
  DashboardSubLabelTone,
  DashboardTableCellDto,
  DashboardTableColumnDto,
  DashboardTableDto,
  DashboardTableRowDto,
  DashboardValueKind,
} from './dashboard.model';

function asRecord(raw: unknown): Record<string, unknown> {
  return raw !== null && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
}

function str(o: Record<string, unknown>, camel: string, pascal: string, fallback = ''): string {
  const v = o[camel] ?? o[pascal];
  if (v === null || v === undefined) {
    return fallback;
  }
  return String(v);
}

function strNull(o: Record<string, unknown>, camel: string, pascal: string): string | null {
  const v = o[camel] ?? o[pascal];
  if (v === null || v === undefined || v === '') {
    return null;
  }
  return String(v);
}

function num(o: Record<string, unknown>, camel: string, pascal: string, fallback = 0): number {
  const v = o[camel] ?? o[pascal];
  if (v === null || v === undefined || v === '') {
    return fallback;
  }
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) ? n : fallback;
}

function tone(v: unknown): DashboardSubLabelTone | null {
  if (v === 'danger' || v === 'success' || v === 'warning' || v === 'muted') {
    return v;
  }
  return null;
}

function normalizeCell(raw: unknown): DashboardTableCellDto {
  const o = asRecord(raw);
  return {
    textAr: str(o, 'textAr', 'TextAr'),
    textEn: str(o, 'textEn', 'TextEn'),
    badgeTone: tone(o['badgeTone'] ?? o['BadgeTone']),
  };
}

function normalizeRow(raw: unknown): DashboardTableRowDto {
  const o = asRecord(raw);
  const cellsRaw = asRecord(o['cells'] ?? o['Cells']);
  const cells: Record<string, DashboardTableCellDto> = {};
  for (const [key, value] of Object.entries(cellsRaw)) {
    cells[key] = normalizeCell(value);
  }
  return {
    publicId: strNull(o, 'publicId', 'PublicId'),
    cells,
  };
}

function normalizeChartBar(raw: unknown): DashboardChartBarDto {
  const o = asRecord(raw);
  return {
    labelAr: str(o, 'labelAr', 'LabelAr'),
    labelEn: str(o, 'labelEn', 'LabelEn'),
    value: num(o, 'value', 'Value'),
  };
}

function normalizeChart(raw: unknown): DashboardChartDto | null {
  if (raw === null || raw === undefined) {
    return null;
  }
  const o = asRecord(raw);
  const barsRaw = o['bars'] ?? o['Bars'];
  return {
    titleAr: str(o, 'titleAr', 'TitleAr'),
    titleEn: str(o, 'titleEn', 'TitleEn'),
    viewAllRoute: strNull(o, 'viewAllRoute', 'ViewAllRoute'),
    bars: Array.isArray(barsRaw) ? barsRaw.map(normalizeChartBar) : [],
  };
}

function normalizeColumn(raw: unknown): DashboardTableColumnDto {
  const o = asRecord(raw);
  return {
    key: str(o, 'key', 'Key'),
    labelAr: str(o, 'labelAr', 'LabelAr'),
    labelEn: str(o, 'labelEn', 'LabelEn'),
  };
}

function normalizeTable(raw: unknown): DashboardTableDto | null {
  if (raw === null || raw === undefined) {
    return null;
  }
  const o = asRecord(raw);
  const columnsRaw = o['columns'] ?? o['Columns'];
  const rowsRaw = o['rows'] ?? o['Rows'];
  return {
    titleAr: str(o, 'titleAr', 'TitleAr'),
    titleEn: str(o, 'titleEn', 'TitleEn'),
    viewAllRoute: strNull(o, 'viewAllRoute', 'ViewAllRoute'),
    columns: Array.isArray(columnsRaw) ? columnsRaw.map(normalizeColumn) : [],
    rows: Array.isArray(rowsRaw) ? rowsRaw.map(normalizeRow) : [],
  };
}

function valueKind(v: unknown): DashboardValueKind | null {
  if (v === 'count' || v === 'money') {
    return v;
  }
  return null;
}

function normalizeKpiCard(raw: unknown): DashboardKpiCardDto {
  const o = asRecord(raw);
  const kind = valueKind(o['valueKind'] ?? o['ValueKind']);
  const amountRaw = o['amount'] ?? o['Amount'];
  const amount =
    amountRaw === null || amountRaw === undefined || amountRaw === ''
      ? null
      : num(o, 'amount', 'Amount', 0);
  return {
    labelAr: str(o, 'labelAr', 'LabelAr'),
    labelEn: str(o, 'labelEn', 'LabelEn'),
    icon: str(o, 'icon', 'Icon', 'dashboard'),
    value: num(o, 'value', 'Value'),
    amount: kind === 'money' ? amount : null,
    valueKind: kind,
    subLabelAr: strNull(o, 'subLabelAr', 'SubLabelAr'),
    subLabelEn: strNull(o, 'subLabelEn', 'SubLabelEn'),
    subLabelTone: tone(o['subLabelTone'] ?? o['SubLabelTone']),
  };
}

function normalizeSection(raw: unknown): DashboardSectionDto {
  const o = asRecord(raw);
  const kpiRaw = o['kpiCards'] ?? o['KpiCards'];
  return {
    profileKey: str(o, 'profileKey', 'ProfileKey'),
    titleAr: str(o, 'titleAr', 'TitleAr'),
    titleEn: str(o, 'titleEn', 'TitleEn'),
    subtitleAr: str(o, 'subtitleAr', 'SubtitleAr'),
    subtitleEn: str(o, 'subtitleEn', 'SubtitleEn'),
    kpiCards: Array.isArray(kpiRaw) ? kpiRaw.map(normalizeKpiCard) : [],
    chart: normalizeChart(o['chart'] ?? o['Chart']),
    table: normalizeTable(o['table'] ?? o['Table']),
  };
}

export function normalizeDashboard(raw: unknown): DashboardDto {
  const o = asRecord(raw);
  const sectionsRaw = o['sections'] ?? o['Sections'];
  return {
    sections: Array.isArray(sectionsRaw) ? sectionsRaw.map(normalizeSection) : [],
  };
}
