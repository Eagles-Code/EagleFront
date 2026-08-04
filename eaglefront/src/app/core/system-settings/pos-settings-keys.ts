export const POS_SETTING_KEYS = {
  defaultWarehousePublicId: 'Core.Pos.DefaultWarehousePublicId',
  defaultReceiptTemplate: 'Core.Pos.DefaultReceiptTemplate',
  defaultReceiptPrinterName: 'Core.Pos.DefaultReceiptPrinterName',
  defaultReceiptPaperWidth: 'Core.Pos.DefaultReceiptPaperWidth',
  defaultAutoPrintInvoice: 'Core.Pos.DefaultAutoPrintInvoice',
  defaultInvoicePrintCopies: 'Core.Pos.DefaultInvoicePrintCopies',
  defaultBarcodeScannerMode: 'Core.Pos.DefaultBarcodeScannerMode',
  defaultCashDrawerEnabled: 'Core.Pos.DefaultCashDrawerEnabled',
  defaultCashDrawerCommand: 'Core.Pos.DefaultCashDrawerCommand',
  defaultOfflineQueuePolicy: 'Core.Pos.DefaultOfflineQueuePolicy',
  inventoryReservationTtlMinutes: 'Core.Pos.InventoryReservationTtlMinutes',
  scaleBarcodeEnabled: 'Core.Pos.ScaleBarcode.Enabled',
  scaleBarcodePrefixes: 'Core.Pos.ScaleBarcode.Prefixes',
  scaleBarcodeTotalLength: 'Core.Pos.ScaleBarcode.TotalLength',
  scaleBarcodeItemCodeStart: 'Core.Pos.ScaleBarcode.ItemCodeStart',
  scaleBarcodeItemCodeLength: 'Core.Pos.ScaleBarcode.ItemCodeLength',
  scaleBarcodeValueStart: 'Core.Pos.ScaleBarcode.ValueStart',
  scaleBarcodeValueLength: 'Core.Pos.ScaleBarcode.ValueLength',
  scaleBarcodeValueType: 'Core.Pos.ScaleBarcode.ValueType',
  scaleBarcodeDecimalPlaces: 'Core.Pos.ScaleBarcode.DecimalPlaces',
  scaleBarcodeCheckDigitEnabled: 'Core.Pos.ScaleBarcode.CheckDigitEnabled',
  scaleBarcodeAllowFallbackToStandard: 'Core.Pos.ScaleBarcode.AllowFallbackToStandard',
  scaleBarcodeTrimItemCodeLeadingZeros: 'Core.Pos.ScaleBarcode.TrimItemCodeLeadingZeros',
  scanNormalizeArabicIndicDigits: 'Core.Pos.Scan.NormalizeArabicIndicDigits',
  scanStandardAllowedLengths: 'Core.Pos.Scan.StandardAllowedLengths',
  scanEnforceStandardAllowedLengths: 'Core.Pos.Scan.EnforceStandardAllowedLengths',
  inventoryNegativeStockAllow: 'Core.Inventory.NegativeStock.Allow',
  salesCreditEnforceLimit: 'Core.Sales.Credit.EnforceLimit',
  salesCreditLimitDefault: 'Core.Sales.Credit.LimitDefault',
} as const;

export const POS_SETTING_KEY_LIST = Object.values(POS_SETTING_KEYS);

export const RECEIPT_TEMPLATE_OPTIONS = [
  { value: 'standard', labelKey: 'posSettings.receiptStandard' },
  { value: 'compact', labelKey: 'posSettings.receiptCompact' },
] as const;

export const PAPER_WIDTH_OPTIONS = [
  { value: '58', labelKey: 'posSettings.paper58' },
  { value: '80', labelKey: 'posSettings.paper80' },
] as const;

export const BARCODE_SCANNER_MODE_OPTIONS = [
  { value: 'keyboard', labelKey: 'posSettings.scannerKeyboard' },
  { value: 'hid', labelKey: 'posSettings.scannerHid' },
  { value: 'camera', labelKey: 'posSettings.scannerCamera' },
] as const;

export const SCALE_VALUE_TYPE_OPTIONS = [
  { value: 'weight', labelKey: 'posSettings.valueTypeWeight' },
  { value: 'price', labelKey: 'posSettings.valueTypePrice' },
] as const;

export const OFFLINE_QUEUE_POLICY_OPTIONS = [
  { value: 'best-effort', labelKey: 'posSettings.offlineBestEffort' },
  { value: 'strict', labelKey: 'posSettings.offlineStrict' },
] as const;

/** Common scale barcode prefix digits (stored as comma-separated in SystemSettings). */
export const SCALE_BARCODE_PREFIX_OPTIONS = [
  '20',
  '21',
  '22',
  '23',
  '24',
  '25',
  '26',
  '27',
  '28',
  '29',
] as const;

export function parseScaleBarcodePrefixesCsv(value: string | null | undefined): Set<string> {
  const selected = new Set<string>();
  if (!value?.trim()) {
    return selected;
  }
  for (const part of value.split(',')) {
    const trimmed = part.trim();
    if (/^\d{1,4}$/.test(trimmed)) {
      selected.add(trimmed);
    }
  }
  return selected;
}

export function formatScaleBarcodePrefixesCsv(selected: Iterable<string>): string {
  return [...selected]
    .map((prefix) => prefix.trim())
    .filter((prefix) => /^\d{1,4}$/.test(prefix))
    .sort((a, b) => Number(a) - Number(b))
    .join(',');
}

export function scaleBarcodePrefixOptionsIncluding(selected: Iterable<string>): string[] {
  const options = new Set<string>(SCALE_BARCODE_PREFIX_OPTIONS);
  for (const prefix of selected) {
    if (/^\d{1,4}$/.test(prefix.trim())) {
      options.add(prefix.trim());
    }
  }
  return [...options].sort((a, b) => Number(a) - Number(b));
}
