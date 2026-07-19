import type { I18nService } from '../../../core/i18n/i18n.service';
import {
  OeeAlertSeverity,
  OeeWorkCenterStatus,
  type OeeAlertDto,
  type OeeReportPeriodPreset,
  type OeeTrendPointDto,
  type OeeWorkCenterRowDto,
  type OeeWorkCenterStatusValue,
} from '../../../core/manufacturing/oee-report.model';
import {
  productionDashboardLocalizedName,
} from '../production-performance-dashboard/production-performance-dashboard.util';

function formatDateOnly(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function oeeReportPeriodRange(
  preset: OeeReportPeriodPreset,
  ref = new Date(),
): { fromDate: string; toDate: string } {
  const to = new Date(ref.getFullYear(), ref.getMonth(), ref.getDate());

  switch (preset) {
    case 'last7Days': {
      const from = new Date(to);
      from.setDate(from.getDate() - 6);
      return { fromDate: formatDateOnly(from), toDate: formatDateOnly(to) };
    }
    case 'last30Days': {
      const from = new Date(to);
      from.setDate(from.getDate() - 29);
      return { fromDate: formatDateOnly(from), toDate: formatDateOnly(to) };
    }
    case 'today':
    default:
      return { fromDate: formatDateOnly(to), toDate: formatDateOnly(to) };
  }
}

export const oeeReportLocalizedName = productionDashboardLocalizedName;
export function oeeReportOeeBarClass(percent: number): string {
  if (percent >= 85) {
    return 'oer-util__fill oer-util__fill--good';
  }
  if (percent >= 70) {
    return 'oer-util__fill oer-util__fill--caution';
  }
  return 'oer-util__fill oer-util__fill--danger';
}

export function oeeReportStatusKey(status: OeeWorkCenterStatusValue): string {
  switch (status) {
    case OeeWorkCenterStatus.Operating:
      return 'manufacturingOeeReport.statusOperating';
    case OeeWorkCenterStatus.Maintenance:
      return 'manufacturingOeeReport.statusMaintenance';
    case OeeWorkCenterStatus.Stopped:
      return 'manufacturingOeeReport.statusStopped';
    default:
      return 'manufacturingOeeReport.statusIdle';
  }
}

export function oeeReportStatusClass(status: OeeWorkCenterStatusValue): string {
  switch (status) {
    case OeeWorkCenterStatus.Operating:
      return 'oer-status oer-status--operating';
    case OeeWorkCenterStatus.Maintenance:
      return 'oer-status oer-status--maintenance';
    case OeeWorkCenterStatus.Stopped:
      return 'oer-status oer-status--stopped';
    default:
      return 'oer-status oer-status--idle';
  }
}

export function oeeReportOeeBadgeClass(percent: number): string {
  if (percent >= 85) {
    return 'oer-oee-badge oer-oee-badge--good';
  }
  if (percent >= 70) {
    return 'oer-oee-badge oer-oee-badge--caution';
  }
  return 'oer-oee-badge oer-oee-badge--danger';
}

export function oeeReportAlertClass(severity: number): string {
  return severity === OeeAlertSeverity.Critical
    ? 'oer-alert oer-alert--critical'
    : 'oer-alert oer-alert--warning';
}

export function oeeReportLocalizedAlertMessage(i18n: I18nService, alert: OeeAlertDto): string {
  return oeeReportLocalizedName(i18n, alert.messageAr, alert.messageEn);
}

export function oeeReportTrendChartMax(points: OeeTrendPointDto[]): number {
  return points.reduce((max, point) => Math.max(max, point.oeePercent), 0);
}

export function oeeReportTrendBarHeight(value: number, max: number): number {
  if (max <= 0) {
    return value > 0 ? 100 : 8;
  }
  return Math.max(8, Math.round((value / max) * 100));
}

export function oeeReportTrendClass(value: number): string {
  if (value > 0) {
    return 'oer-kpi__trend oer-kpi__trend--up';
  }
  if (value < 0) {
    return 'oer-kpi__trend oer-kpi__trend--down';
  }
  return 'oer-kpi__trend oer-kpi__trend--flat';
}

export function oeeReportFormatTrend(
  i18n: I18nService,
  value: number,
): string {
  const abs = Math.abs(value);
  const formatted = abs.toLocaleString(i18n.lang() === 'ar' ? 'ar-EG' : 'en-US', {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  });
  const sign = value > 0 ? '+' : value < 0 ? '−' : '';
  return i18n.translate('manufacturingOeeReport.trendFromPrevious', { value: `${sign}${formatted}` });
}

export function oeeReportRelativeTime(i18n: I18nService, iso: string | null): string {
  if (!iso) {
    return '—';
  }
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return '—';
  }
  const diffMs = Date.now() - date.getTime();
  const minutes = Math.floor(diffMs / 60_000);
  if (minutes < 1) {
    return i18n.translate('manufacturingOeeReport.lastUpdateNow');
  }
  if (minutes < 60) {
    return i18n.translate('manufacturingOeeReport.lastUpdateMinutes', { count: String(minutes) });
  }
  const hours = Math.floor(minutes / 60);
  if (hours < 24) {
    return i18n.translate('manufacturingOeeReport.lastUpdateHours', { count: String(hours) });
  }
  const days = Math.floor(hours / 24);
  return i18n.translate('manufacturingOeeReport.lastUpdateDays', { count: String(days) });
}

function csvEscape(value: string): string {
  if (/[",\n]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

export function oeeReportExportCsv(
  rows: OeeWorkCenterRowDto[],
  i18n: I18nService,
  headers: string[],
): string {
  const lines = [headers.join(',')];
  for (const row of rows) {
    lines.push(
      [
        row.workCenterCode,
        oeeReportLocalizedName(i18n, row.workCenterNameAr, row.workCenterNameEn),
        i18n.translate(oeeReportStatusKey(row.status)),
        row.utilizationPercent.toFixed(1),
        row.availabilityPercent.toFixed(1),
        row.performancePercent.toFixed(1),
        row.qualityPercent.toFixed(1),
        row.oeePercent.toFixed(1),
      ]
        .map(csvEscape)
        .join(','),
    );
  }
  return `\uFEFF${lines.join('\n')}`;
}

export function oeeReportDownloadCsv(filename: string, csv: string): void {
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}
