import type { StyleVariantId } from './style-variant.constants';

/** Modern dashboard layout is the default for all themes; tokens supply colors. */
export function isModernDashboardStyle(_variant?: StyleVariantId): boolean {
  return true;
}
