import type { I18nService } from '../../../core/i18n/i18n.service';
import type { LocaleId } from '../../../core/i18n/locale.util';
import type {
  ProjectReportColumnDto,
  ProjectReportDto,
  ProjectReportRowDto,
  ProjectReportSummaryCardDto,
} from '../../../core/models/project-report.model';
import type { PrintDocumentKind } from '../../../core/print-export/print-document-kinds';
import { mapTabularReportToDocument } from '../../../core/print-export/mappers/tabular-report.mapper';
import type { PrintDocumentRequest } from '../../../core/print-export/models/print-document.model';

export interface ProjectWorkspacePrintInput {
  report: ProjectReportDto;
  i18n: I18nService;
  subtitle?: string | null;
  documentKind?: PrintDocumentKind | null;
}

export function mapProjectReportToPrintDocument(input: ProjectWorkspacePrintInput): PrintDocumentRequest {
  const lang = input.i18n.lang() as LocaleId;
  const { report } = input;

  return mapTabularReportToDocument({
    title: report.title,
    subtitle: input.subtitle ?? null,
    summaryCards: report.summaryCards.map((card: ProjectReportSummaryCardDto) => ({
      label: card.label,
      value: card.value,
    })),
    columns: report.columns
      .filter((c: ProjectReportColumnDto) => c.visible !== false)
      .sort((a: ProjectReportColumnDto, b: ProjectReportColumnDto) => a.order - b.order)
      .map((c: ProjectReportColumnDto) => ({
        key: c.key,
        header: c.header,
        align: (c.align === 'end' ? 'end' : c.align === 'start' ? 'start' : 'center') as 'start' | 'center' | 'end',
        order: c.order,
        visible: c.visible ?? true,
        format: (c.format === 'number' ? 'number' : 'text') as 'text' | 'number',
      })),
    rows: report.rows.map((row: ProjectReportRowDto) => ({
      cells: row.cells,
    })),
    locale: lang,
    documentKind: input.documentKind ?? null,
  });
}

export function projectReportFileName(
  projectCode: string,
  reportType: string,
): string {
  const safeCode = projectCode.trim().replace(/[^\w-]+/g, '_') || 'project';
  return `${safeCode}-${reportType}`;
}
