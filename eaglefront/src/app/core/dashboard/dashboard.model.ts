export type DashboardSubLabelTone = 'danger' | 'success' | 'warning' | 'muted';

export type DashboardValueKind = 'count' | 'money';

export interface DashboardKpiCardDto {
  labelAr: string;
  labelEn: string;
  icon: string;
  value: number;
  amount?: number | null;
  valueKind?: DashboardValueKind | null;
  subLabelAr?: string | null;
  subLabelEn?: string | null;
  subLabelTone?: DashboardSubLabelTone | null;
}

export interface DashboardChartBarDto {
  labelAr: string;
  labelEn: string;
  value: number;
}

export interface DashboardChartDto {
  titleAr: string;
  titleEn: string;
  viewAllRoute?: string | null;
  bars: DashboardChartBarDto[];
}

export interface DashboardTableColumnDto {
  key: string;
  labelAr: string;
  labelEn: string;
}

export interface DashboardTableCellDto {
  textAr: string;
  textEn: string;
  badgeTone?: DashboardSubLabelTone | null;
}

export interface DashboardTableRowDto {
  publicId?: string | null;
  cells: Record<string, DashboardTableCellDto>;
}

export interface DashboardTableDto {
  titleAr: string;
  titleEn: string;
  viewAllRoute?: string | null;
  columns: DashboardTableColumnDto[];
  rows: DashboardTableRowDto[];
}

export interface DashboardSectionDto {
  profileKey: string;
  titleAr: string;
  titleEn: string;
  subtitleAr: string;
  subtitleEn: string;
  kpiCards: DashboardKpiCardDto[];
  chart?: DashboardChartDto | null;
  table?: DashboardTableDto | null;
}

export interface DashboardDto {
  sections: DashboardSectionDto[];
}
