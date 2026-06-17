import type { ProductDetailDto } from '../../../core/models/product.model';
import type { PurchaseOrderLineDto } from '../../../core/purchases/purchase-order.model';
import { normalizeGuidString } from '../../../core/organizations/organization-dto-normalize';
import { calcPurchaseOrderLineAmounts, roundMoney } from './purchase-invoice.util';

export interface PurchaseInvoicePoDraftLineSeed {
  id: string;
  productPublicId: string;
  productCode: string;
  productNameAr: string;
  productNameEn: string;
  productVariantPublicId: string | null;
  unitPublicId: string;
  unitNameAr: string;
  unitNameEn: string;
  qty: number;
  unitCost: number;
  discountAmount: number;
  lineTotal: number;
  taxAmount: number;
  netLineTotal: number;
  hasBatch: boolean;
  batchNo: string | null;
  productionDate: string | null;
  expiryDate: string | null;
  hasSerial: boolean;
  serialNo: string | null;
}

export function expandPurchaseOrderLineToDraftRows(
  line: PurchaseOrderLineDto,
  product: ProductDetailDto,
  taxRatePercent: number,
  newLocalLineId: () => string,
): PurchaseInvoicePoDraftLineSeed[] {
  const unitId =
    normalizeGuidString(line.unitPublicId) || line.unitPublicId;
  if (!product.hasSerial) {
    const amounts = calcPurchaseOrderLineAmounts(
      line.qty,
      line.unitCost,
      line.discountAmount,
      taxRatePercent,
    );
    return [
      {
        id: newLocalLineId(),
        productPublicId: line.productPublicId,
        productCode: line.productCode,
        productNameAr: line.productNameAr,
        productNameEn: line.productNameEn,
        productVariantPublicId: line.productVariantPublicId ?? null,
        unitPublicId: unitId,
        unitNameAr: line.unitNameAr,
        unitNameEn: line.unitNameEn,
        qty: line.qty,
        unitCost: line.unitCost,
        discountAmount: line.discountAmount,
        ...amounts,
        hasBatch: product.hasBatch,
        batchNo: null,
        productionDate: null,
        expiryDate: null,
        hasSerial: false,
        serialNo: null,
      },
    ];
  }

  const rowCount = Math.max(1, Math.floor(line.qty));
  const discountPerRow = roundMoney(line.discountAmount / rowCount);
  const rows: PurchaseInvoicePoDraftLineSeed[] = [];

  for (let i = 0; i < rowCount; i += 1) {
    const isLast = i === rowCount - 1;
    const discountAmount = isLast
      ? roundMoney(line.discountAmount - discountPerRow * (rowCount - 1))
      : discountPerRow;
    const amounts = calcPurchaseOrderLineAmounts(1, line.unitCost, discountAmount, taxRatePercent);
    rows.push({
      id: newLocalLineId(),
      productPublicId: line.productPublicId,
      productCode: line.productCode,
      productNameAr: line.productNameAr,
      productNameEn: line.productNameEn,
      productVariantPublicId: line.productVariantPublicId ?? null,
      unitPublicId: unitId,
      unitNameAr: line.unitNameAr,
      unitNameEn: line.unitNameEn,
      qty: 1,
      unitCost: line.unitCost,
      discountAmount,
      ...amounts,
      hasBatch: product.hasBatch,
      batchNo: null,
      productionDate: null,
      expiryDate: null,
      hasSerial: true,
      serialNo: null,
    });
  }

  return rows;
}
