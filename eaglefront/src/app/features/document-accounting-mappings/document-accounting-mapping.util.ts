import type { I18nService } from '../../core/i18n/i18n.service';
import { resolveApiError } from '../../core/api/resolve-api-error.util';

export function resolveDocumentAccountingMappingError(err: unknown, i18n: I18nService): string {
  return resolveApiError(err, i18n, { fallbackKey: 'documentAccountingMappingManagement.errorGeneric' });
}
