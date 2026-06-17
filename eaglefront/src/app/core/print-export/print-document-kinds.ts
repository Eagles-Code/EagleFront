export const PRINT_DOCUMENT_KINDS = [
  'tabular',
  'inventory-transfer',
  'purchase-invoice',
  'sales-invoice',
  'sales-quotation',
  'receipt-voucher',
  'payment-voucher',
  'thermal-receipt',
] as const;

export type PrintDocumentKind = (typeof PRINT_DOCUMENT_KINDS)[number];

export const PRINT_DOCUMENT_KIND_I18N: Record<PrintDocumentKind, string> = {
  tabular: 'printTemplates.kindTabular',
  'inventory-transfer': 'printTemplates.kindInventoryTransfer',
  'purchase-invoice': 'printTemplates.kindPurchaseInvoice',
  'sales-invoice': 'printTemplates.kindSalesInvoice',
  'sales-quotation': 'printTemplates.kindSalesQuotation',
  'receipt-voucher': 'printTemplates.kindReceiptVoucher',
  'payment-voucher': 'printTemplates.kindPaymentVoucher',
  'thermal-receipt': 'printTemplates.kindThermalReceipt',
};

export function isPrintDocumentKind(value: string): value is PrintDocumentKind {
  return (PRINT_DOCUMENT_KINDS as readonly string[]).includes(value);
}
