import type { SalesInvoiceDetailDto, SalesInvoiceLineDto } from '../../../core/sales/sales-invoice.model';
import type { PosLinePayload, ProductSaleScanResultDto } from '../../../core/sales/sales-pos.model';
import type { ProductListItemDto } from '../../../core/models/product.model';

export function roundMoney(value: number): number {
  return Math.round(value * 100) / 100;
}

export function calcLineAmounts(qty: number, unitPrice: number, discountAmount = 0, taxAmount = 0) {
  const lineTotal = roundMoney(qty * unitPrice);
  const netLineTotal = roundMoney(lineTotal - discountAmount + taxAmount);
  return { lineTotal, discountAmount, taxAmount, netLineTotal };
}

export function lineToPayload(line: SalesInvoiceLineDto): PosLinePayload {
  return {
    productPublicId: line.productPublicId,
    productVariantPublicId: line.productVariantPublicId ?? null,
    unitPublicId: line.unitPublicId,
    qty: line.qty,
    unitPrice: line.unitPrice,
    lineTotal: line.lineTotal,
    discountAmount: line.discountAmount,
    taxAmount: line.taxAmount,
    netLineTotal: line.netLineTotal,
    batchPublicId: line.batchPublicId ?? null,
    serialNumbers: line.serialNumbers ?? null,
  };
}

export function buildLinePayload(
  productPublicId: string,
  productVariantPublicId: string | null | undefined,
  unitPublicId: string,
  qty: number,
  unitPrice: number,
  options?: {
    barcodeSnapshot?: string | null;
    batchPublicId?: string | null;
    serialNumbers?: string[] | null;
  },
): PosLinePayload {
  const amounts = calcLineAmounts(qty, unitPrice);
  return {
    productPublicId,
    productVariantPublicId: productVariantPublicId ?? null,
    unitPublicId,
    qty,
    unitPrice,
    ...amounts,
    barcodeSnapshot: options?.barcodeSnapshot ?? null,
    batchPublicId: options?.batchPublicId ?? null,
    serialNumbers: options?.serialNumbers ?? null,
  };
}

export function scanDefaultQty(scan: ProductSaleScanResultDto): number {
  if (scan.parsedEmbeddedValue != null && scan.parsedEmbeddedValue > 0) {
    return scan.parsedEmbeddedValue;
  }
  return 1;
}

export function productListLabel(p: ProductListItemDto, lang: 'ar' | 'en'): string {
  return lang === 'en' ? p.nameEn || p.nameAr : p.nameAr || p.nameEn;
}

export function detailTotals(detail: SalesInvoiceDetailDto | null): {
  subTotal: number;
  taxAmount: number;
  extraAmount: number;
  netTotal: number;
} {
  if (!detail) {
    return { subTotal: 0, taxAmount: 0, extraAmount: 0, netTotal: 0 };
  }
  return {
    subTotal: detail.subTotal,
    taxAmount: detail.taxAmount,
    extraAmount: detail.extraAmount,
    netTotal: detail.netTotal,
  };
}

export interface PosCartLineAmounts {
  lineTotal: number;
  discountAmount: number;
  taxAmount: number;
  netLineTotal: number;
}

export function cartTotals(
  lines: PosCartLineAmounts[],
  extraAmount: number,
): { subTotal: number; taxAmount: number; extraAmount: number; netTotal: number } {
  const subTotal = roundMoney(lines.reduce((sum, line) => sum + line.lineTotal, 0));
  const taxAmount = roundMoney(lines.reduce((sum, line) => sum + line.taxAmount, 0));
  const extra = roundMoney(extraAmount);
  const netTotal = roundMoney(
    lines.reduce((sum, line) => sum + line.netLineTotal, 0) + extra,
  );
  return { subTotal, taxAmount, extraAmount: extra, netTotal };
}
