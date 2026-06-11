import type { I18nService } from '../i18n/i18n.service';
import type { LocaleId } from '../i18n/locale.util';
import { mapTabularReportToDocument } from '../print-export/mappers/tabular-report.mapper';
import type { PrintColumnDefinition, PrintDocumentRequest } from '../print-export/models/print-document.model';
import type {
  InventoryTransferDetailDto,
  InventoryTransferFulfillmentStatusValue,
  InventoryTransferLineDto,
} from './inventory-transfer.model';

export function mapInventoryTransferDetailToDocument(options: {
  detail: InventoryTransferDetailDto;
  locale: LocaleId;
  i18n: I18nService;
  statusLabel: (status: InventoryTransferFulfillmentStatusValue) => string;
  warehouseName: (kind: 'from' | 'to') => string;
  productName: (line: InventoryTransferLineDto) => string;
  unitName: (line: InventoryTransferLineDto) => string;
  formatDate: (value?: string | null) => string;
}): PrintDocumentRequest {
  const { detail, locale, i18n } = options;
  const t = (key: string) => i18n.translate(key);

  const filters: { label: string; value: string }[] = [
    { label: t('inventoryTransferDetail.fromWarehouse'), value: options.warehouseName('from') },
    { label: t('inventoryTransferDetail.toWarehouse'), value: options.warehouseName('to') },
    { label: t('inventoryTransferDetail.transferDate'), value: options.formatDate(detail.transferDate) },
    {
      label: t('inventoryTransferManagement.colStatus'),
      value: options.statusLabel(detail.fulfillmentStatus),
    },
  ];

  if (detail.transportResponsible?.trim()) {
    filters.push({
      label: t('inventoryTransferDetail.transportResponsible'),
      value: detail.transportResponsible.trim(),
    });
  }
  if (detail.stockRequestCode?.trim()) {
    filters.push({
      label: t('inventoryTransferDetail.linkedStockRequest'),
      value: `#${detail.stockRequestCode.trim()}`,
    });
  }
  if (detail.postedAt) {
    filters.push({
      label: t('inventoryTransferDetail.postedAt'),
      value: options.formatDate(detail.postedAt),
    });
  }
  if (detail.postedByName?.trim()) {
    filters.push({
      label: t('inventoryTransferDetail.postedBy'),
      value: detail.postedByName.trim(),
    });
  }
  if (detail.receivedAtUtc) {
    filters.push({
      label: t('inventoryTransferDetail.receivedAt'),
      value: options.formatDate(detail.receivedAtUtc),
    });
  }
  if (detail.receivedByName?.trim()) {
    filters.push({
      label: t('inventoryTransferDetail.receivedBy'),
      value: detail.receivedByName.trim(),
    });
  }
  if (detail.notes?.trim()) {
    filters.push({ label: t('inventoryTransferDetail.notes'), value: detail.notes.trim() });
  }

  const columns: PrintColumnDefinition[] = [
    { key: 'product', header: t('inventoryTransferDetail.colProduct'), order: 0, visible: true },
    { key: 'code', header: t('inventoryTransferDetail.colCode'), order: 1, visible: true },
    { key: 'unit', header: t('inventoryTransferDetail.colUnit'), order: 2, visible: true },
    { key: 'expected', header: t('inventoryTransferDetail.colExpected'), order: 3, visible: true, align: 'end' },
    { key: 'received', header: t('inventoryTransferDetail.colReceived'), order: 4, visible: true, align: 'end' },
    { key: 'remaining', header: t('inventoryTransferDetail.colRemaining'), order: 5, visible: true, align: 'end' },
    { key: 'batch', header: t('inventoryTransferDetail.colBatch'), order: 6, visible: true },
    { key: 'serial', header: t('inventoryTransferDetail.colSerial'), order: 7, visible: true },
    { key: 'note', header: t('inventoryTransferDetail.colNote'), order: 8, visible: true },
  ];

  const totalExpected = detail.lines.reduce((sum, line) => sum + line.expectedQty, 0);
  const totalReceived = detail.lines.reduce((sum, line) => sum + line.receivedQty, 0);

  return mapTabularReportToDocument({
    title: `${t('inventoryTransferDetail.pageTitle')} #${detail.code}`,
    subtitle: options.statusLabel(detail.fulfillmentStatus),
    filters,
    columns,
    rows: detail.lines.map((line) => ({
      cells: [
        options.productName(line),
        line.productCode,
        options.unitName(line),
        String(line.expectedQty),
        String(line.receivedQty),
        String(line.remainingQty),
        line.batchNo ?? '—',
        line.serialNo ?? '—',
        line.lineNote ?? '—',
      ],
    })),
    totals: [
      { label: t('inventoryTransferDetail.colExpected'), value: String(totalExpected) },
      { label: t('inventoryTransferDetail.colReceived'), value: String(totalReceived), emphasize: true },
    ],
    signatures: [
      { label: t('inventoryTransferDetail.signatureSender'), subtitle: detail.postedByName ?? null },
      { label: t('inventoryTransferDetail.signatureReceiver'), subtitle: detail.receivedByName ?? null },
    ],
    locale,
    documentKind: 'inventory-transfer',
  });
}
