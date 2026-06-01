import { HttpErrorResponse } from '@angular/common/http';
import { ApiBusinessError } from '../../core/errors/api-business.error';
import type { I18nService } from '../../core/i18n/i18n.service';
import type { ApiResponse } from '../../core/models/api-response.model';
import type { PartnerListItemDto, PartnerTypeValue } from '../../core/models/partner.model';
import { BalanceType, PartnerType } from '../../core/models/partner.model';
import { defaultOpeningBalanceTypeForPartner } from './partner-ledger.util';
import type { CodeLookupItem } from '../../core/models/code-lookup.model';

function apiErrorCodeFromBody(body: unknown): string | null {
  if (!body || typeof body !== 'object') {
    return null;
  }
  const o = body as ApiResponse<unknown> & { Code?: string | null };
  const code = o.code ?? o.Code;
  return typeof code === 'string' && code.trim() ? code.trim() : null;
}

export function partnerDisplayName(
  row: Pick<PartnerListItemDto, 'nameAr' | 'nameEn'>,
  lang: string,
): string {
  if (lang === 'ar') {
    return row.nameAr || row.nameEn;
  }
  return row.nameEn || row.nameAr;
}

export function bilingualLabel(ar: string, en: string, lang: string): string {
  if (lang === 'ar') {
    return ar || en;
  }
  return en || ar;
}

export function lookupLabel(item: CodeLookupItem, lang: string): string {
  return bilingualLabel(item.nameAr, item.nameEn, lang) || item.code;
}

export function partnerTypeLabel(type: PartnerTypeValue, i18n: I18nService): string {
  switch (type) {
    case PartnerType.Supplier:
      return i18n.translate('partnerManagement.typeSupplier');
    case PartnerType.Both:
      return i18n.translate('partnerManagement.typeBoth');
    default:
      return i18n.translate('partnerManagement.typeCustomer');
  }
}

export function balanceTypeLabel(type: number, i18n: I18nService): string {
  return type === BalanceType.Credit
    ? i18n.translate('partnerManagement.balanceCredit')
    : i18n.translate('partnerManagement.balanceDebit');
}

/** Prefer report/current balance; fall back to opening balance from partner detail. */
export function partnerBalanceAmount(
  row: Pick<PartnerListItemDto, 'openingBalance'> & { currentBalance?: number | null },
): number {
  const current = row.currentBalance;
  if (current !== null && current !== undefined && current !== 0) {
    return current;
  }
  if (row.openingBalance !== 0) {
    return row.openingBalance;
  }
  return current ?? row.openingBalance;
}

export function partnerOpeningBalanceLabel(
  row: Pick<PartnerListItemDto, 'openingBalance' | 'openingBalanceType' | 'partnerType'> & {
    currentBalance?: number | null;
  },
  i18n: I18nService,
  lang: string,
): string {
  const amount = formatMoney(partnerBalanceAmount(row), lang);
  const balanceType = row.openingBalanceType ?? defaultOpeningBalanceTypeForPartner(row.partnerType);
  const type = balanceTypeLabel(balanceType, i18n);
  return `${amount} (${type})`;
}

export function formatMoney(value: number, lang: string): string {
  return new Intl.NumberFormat(lang === 'ar' ? 'ar-SA' : 'en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);
}

export function resolvePartnerFormError(err: unknown, i18n: I18nService): string {
  let code: string | null = null;
  if (err instanceof ApiBusinessError) {
    return err.message;
  }
  if (err instanceof HttpErrorResponse) {
    if (err.status === 403) {
      return i18n.translate('partnerForm.errorForbidden');
    }
    code = apiErrorCodeFromBody(err.error);
    if (!code) {
      return i18n.translate('login.errors.network');
    }
  } else {
    return i18n.translate('login.errors.generic');
  }

  const key = `partnerForm.apiErrors.${code.replace(/\./g, '_')}`;
  const translated = i18n.translate(key);
  return translated !== key ? translated : code;
}

export function partnerInitial(name: string): string {
  const t = name.trim();
  if (!t) {
    return '?';
  }
  return t.charAt(0);
}
