import type { I18nService } from '../i18n/i18n.service';
import type { PrintDocumentRequest } from '../print-export/models/print-document.model';
import type { BomRoutingSummaryDto } from './bom-routing.model';
import { RoutingOperationStatus } from './bom.model';

export function buildBomRoutingPrintDocument(
  summary: BomRoutingSummaryDto,
  i18n: I18nService,
): PrintDocumentRequest {
  const lang = i18n.lang();
  const productName = lang === 'en' ? summary.productNameEn : summary.productNameAr;
  const title = i18n.translate('manufacturingRouting.printTitle', { code: summary.bomCode });

  return {
    title,
    subtitle: `${summary.productCode} — ${productName}`,
    locale: lang === 'en' ? 'en' : 'ar',
    direction: lang === 'en' ? 'ltr' : 'rtl',
    documentKind: 'manufacturing-bom-routing',
    filters: [
      { label: i18n.translate('manufacturingRouting.statWorkCenters'), value: String(summary.workCenterCount) },
      {
        label: i18n.translate('manufacturingRouting.statTotalSetup'),
        value: `${summary.totalSetupTimeMinutes} ${i18n.translate('manufacturingRouting.minutesUnit')}`,
      },
    ],
    summaryCards: [
      {
        label: i18n.translate('manufacturingRouting.statTotalSetup'),
        value: String(summary.totalSetupTimeMinutes),
      },
      {
        label: i18n.translate('manufacturingRouting.statAvgCycle'),
        value: String(summary.averageCycleTimeMinutesPerUnit),
      },
      {
        label: i18n.translate('manufacturingRouting.statWorkCenters'),
        value: String(summary.workCenterCount),
      },
      {
        label: i18n.translate('manufacturingRouting.statEfficiency'),
        value: `${summary.routingEfficiencyPercent}%`,
      },
    ],
    columns: [
      { key: 'sequence', header: '#', align: 'center', width: 48 },
      { key: 'name', header: i18n.translate('manufacturingRouting.colProcessName') },
      { key: 'workCenter', header: i18n.translate('manufacturingRouting.colWorkCenter') },
      { key: 'setup', header: i18n.translate('manufacturingBomForm.colSetupTime'), align: 'end' },
      { key: 'cycle', header: i18n.translate('manufacturingBomForm.colRunTime'), align: 'end' },
      { key: 'status', header: i18n.translate('manufacturingRouting.colStatus'), align: 'center' },
    ],
    rows: summary.operations.map((op) => ({
      cells: [
        String(op.sequenceNo),
        lang === 'en' ? op.nameEn : op.nameAr,
        `${op.workCenterCode} — ${lang === 'en' ? op.workCenterNameEn : op.workCenterNameAr}`,
        String(op.setupTimeMinutes),
        String(op.runTimeMinutesPerUnit),
        op.status === RoutingOperationStatus.UnderReview
          ? i18n.translate('manufacturingRouting.statusUnderReview')
          : i18n.translate('manufacturingRouting.statusActive'),
      ],
    })),
    notes:
      summary.notes.length > 0
        ? summary.notes
            .map((note) => (lang === 'en' ? note.textEn : note.textAr))
            .filter(Boolean)
            .join('\n\n')
        : null,
  };
}
