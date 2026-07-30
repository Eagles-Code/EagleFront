import { I18nService } from '../../core/i18n/i18n.service';

export function resolveMasterDataImportError(i18n: I18nService, code: string | null, message: string | null): string {
  const key = (code ?? message ?? '').trim();
  if (!key) {
    return i18n.translate('dataImport.errorGeneric');
  }
  const translated = i18n.translate(key);
  if (translated !== key) {
    return translated;
  }
  return message?.trim() || key;
}

export function formatErrorRowNumbers(rows: readonly number[]): string {
  if (rows.length === 0) {
    return '';
  }
  return rows.join('، ');
}
