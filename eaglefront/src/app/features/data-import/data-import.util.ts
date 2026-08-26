import { I18nService } from '../../core/i18n/i18n.service';
import type { LocaleId } from '../../core/i18n/locale.util';
import { AR_MESSAGES, EN_MESSAGES } from '../../core/i18n/messages/ui.messages';

/** API error codes stored as flat dotted keys under `dataImport` in ui.messages. */
function lookupDataImportApiError(lang: LocaleId, apiCode: string): string | undefined {
  const dataImport = (lang === 'en' ? EN_MESSAGES : AR_MESSAGES).dataImport as Record<string, unknown>;
  const msg = dataImport[apiCode];
  return typeof msg === 'string' ? msg : undefined;
}

export function resolveMasterDataImportError(i18n: I18nService, code: string | null, message: string | null): string {
  const key = (code ?? message ?? '').trim();
  if (!key) {
    return i18n.translate('dataImport.errorGeneric');
  }

  const lang = i18n.lang();
  const direct = lookupDataImportApiError(lang, key) ?? (lang !== 'ar' ? lookupDataImportApiError('ar', key) : undefined);
  if (direct) {
    return direct;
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
