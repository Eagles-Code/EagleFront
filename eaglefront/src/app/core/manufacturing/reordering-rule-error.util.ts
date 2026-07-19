import type { ApiBusinessError } from '../errors/api-business.error';

const REORDERING_RULE_ERROR_KEYS: Record<string, string> = {
  'Manufacturing.ReorderingRuleNotFound': 'manufacturingReorderingRuleErrors.notFound',
  'Manufacturing.ReorderingRuleDuplicate': 'manufacturingReorderingRuleErrors.duplicate',
  'Manufacturing.ReorderingRuleInvalidQty': 'manufacturingReorderingRuleErrors.invalidQty',
  ProductNotFound: 'manufacturingReorderingRuleErrors.productNotFound',
  'Product.NotFound': 'manufacturingReorderingRuleErrors.productNotFound',
  WarehouseNotFound: 'manufacturingReorderingRuleErrors.warehouseNotFound',
  'Warehouse.NotFound': 'manufacturingReorderingRuleErrors.warehouseNotFound',
};

export function resolveReorderingRuleErrorKey(err: unknown): string | null {
  if (!err || typeof err !== 'object') {
    return null;
  }
  const business = err as ApiBusinessError;
  const code = business.code ?? business.errors?.[0] ?? null;
  if (!code || typeof code !== 'string') {
    return null;
  }
  return REORDERING_RULE_ERROR_KEYS[code] ?? null;
}
