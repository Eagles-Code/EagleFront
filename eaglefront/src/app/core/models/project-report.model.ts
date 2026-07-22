export interface ProjectReportColumnDto {
  key: string;
  header: string;
  align?: string;
  order: number;
  visible?: boolean;
  format?: string;
}

export interface ProjectReportRowDto {
  cells: string[];
}

export interface ProjectReportSummaryCardDto {
  label: string;
  value: string;
}

export interface ProjectReportDto {
  title: string;
  columns: ProjectReportColumnDto[];
  rows: ProjectReportRowDto[];
  summaryCards: ProjectReportSummaryCardDto[];
}
