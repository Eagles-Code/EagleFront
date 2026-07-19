import type { ApiBusinessError } from '../errors/api-business.error';

const PRODUCTION_ORDER_ERROR_KEYS: Record<string, string> = {
  'Manufacturing.ProductionOrderNotFound': 'manufacturingProductionOrderErrors.notFound',
  'Manufacturing.ProductionOrderNotEditable': 'manufacturingProductionOrderErrors.notEditable',
  'Manufacturing.ProductionOrderInvalidTransition': 'manufacturingProductionOrderErrors.invalidTransition',
  'Manufacturing.ProductionOrderInsufficientStock': 'manufacturingProductionOrderErrors.insufficientStock',
  'Manufacturing.ProductionOrderWorkOrdersIncomplete': 'manufacturingProductionOrderErrors.workOrdersIncomplete',
  'Manufacturing.IssueQtyExceedsRemaining': 'manufacturingProductionOrderErrors.issueQtyExceedsRemaining',
  'Manufacturing.ReceiptQtyExceedsRemaining': 'manufacturingProductionOrderErrors.receiptQtyExceedsRemaining',
  'Manufacturing.ProductionOrderByProductNotFound': 'manufacturingProductionOrderErrors.byProductNotFound',
  'Manufacturing.ProductionOrderByProductNotEditable': 'manufacturingProductionOrderErrors.byProductNotEditable',
  'Manufacturing.ProductionOrderByProductDuplicate': 'manufacturingProductionOrderErrors.byProductDuplicate',
  'Manufacturing.ProductionOrderByProductCostShareExceeded': 'manufacturingProductionOrderErrors.byProductCostShareExceeded',
  'Manufacturing.BomNotApproved': 'manufacturingProductionOrderErrors.bomNotApproved',
  'Manufacturing.BomKitCannotCreateProductionOrder': 'manufacturingProductionOrderErrors.bomKitCannotCreate',
  'Manufacturing.SettingsAccountsMissing': 'manufacturingProductionOrderErrors.settingsAccountsMissing',
  ProductNotFound: 'manufacturingProductionOrderErrors.productNotFound',
  'Product.NotFound': 'manufacturingProductionOrderErrors.productNotFound',
  WarehouseNotFound: 'manufacturingProductionOrderErrors.warehouseNotFound',
  'Warehouse.NotFound': 'manufacturingProductionOrderErrors.warehouseNotFound',
  BranchNotFound: 'manufacturingProductionOrderErrors.branchNotFound',
  'Branch.NotFound': 'manufacturingProductionOrderErrors.branchNotFound',
};

export function resolveProductionOrderErrorKey(err: unknown): string | null {
  if (!err || typeof err !== 'object') {
    return null;
  }
  const business = err as ApiBusinessError;
  const code = business.code ?? business.errors?.[0] ?? null;
  if (!code || typeof code !== 'string') {
    return null;
  }
  return PRODUCTION_ORDER_ERROR_KEYS[code] ?? null;
}
