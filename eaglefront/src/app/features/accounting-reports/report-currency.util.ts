import type { AccountChartRowDto } from '../../core/models/account.model';
import type { CodeLookupItem } from '../../core/models/code-lookup.model';
import type { CurrentUser } from '../../core/models/identity.model';
import { normalizeGuidString } from '../../core/organizations/organization-dto-normalize';
import { accountCurrencyCode } from '../accounts/account-currency.util';

export function userDefaultCurrencyCode(user: CurrentUser | null | undefined): string | null {
  const code = user?.systemUiPreferences?.defaultCurrencyCode?.trim();
  return code || null;
}

/** Organization default (by public id) then codes from org / user system prefs. */
export function resolveDefaultCurrencyLookupItem(
  currencies: readonly CodeLookupItem[],
  options: {
    preferredPublicId?: string | null;
    orgCurrencyCode?: string | null;
    userCurrencyCode?: string | null;
  },
): CodeLookupItem | null {
  const preferredPublicId = options.preferredPublicId?.trim();
  if (preferredPublicId) {
    const normalized = normalizeGuidString(preferredPublicId);
    const byId = currencies.find(
      (c) => normalizeGuidString(c.publicId) === normalized || c.publicId === preferredPublicId,
    );
    if (byId) {
      return byId;
    }
  }

  for (const rawCode of [options.orgCurrencyCode, options.userCurrencyCode]) {
    const code = rawCode?.trim();
    if (!code) {
      continue;
    }
    const byCode = currencies.find((c) => c.code.trim().toUpperCase() === code.toUpperCase());
    if (byCode) {
      return byCode;
    }
  }

  return null;
}

export function currencyDisplayLabel(code: string | null | undefined, lang: string): string {
  if (!code?.trim()) {
    return '—';
  }
  const c = code.trim().toUpperCase();
  const loc = lang === 'ar' ? 'ar' : 'en';
  try {
    const dn = new Intl.DisplayNames([loc], { type: 'currency' });
    const name = dn.of(c);
    return name ? `${name} (${c})` : c;
  } catch {
    return c;
  }
}

export function formatReportMoney(
  value: number,
  lang: string,
  currencyCode?: string | null,
): string {
  const code = currencyCode?.trim().toUpperCase();
  if (code) {
    try {
      return new Intl.NumberFormat(lang === 'ar' ? 'ar' : 'en-US', {
        style: 'currency',
        currency: code,
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      }).format(value);
    } catch {
      /* fall through */
    }
  }
  return new Intl.NumberFormat(lang === 'ar' ? 'ar-EG' : 'en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);
}

export function resolveAccountCurrencyCode(
  account: Pick<AccountChartRowDto, 'currencyCode' | 'currencyPublicId'> | undefined,
  lookupByKey: ReadonlyMap<string, CodeLookupItem>,
  fallbackCode: string | null,
): string | null {
  if (!account) {
    return fallbackCode;
  }
  return accountCurrencyCode(account, lookupByKey) || fallbackCode;
}

export function buildChartByPublicId(chart: AccountChartRowDto[]): Map<string, AccountChartRowDto> {
  const map = new Map<string, AccountChartRowDto>();
  for (const row of chart) {
    map.set(row.publicId, row);
  }
  return map;
}
