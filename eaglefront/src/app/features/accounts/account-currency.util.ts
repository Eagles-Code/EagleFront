import type { AccountChartRowDto } from '../../core/models/account.model';
import type { CodeLookupItem } from '../../core/models/code-lookup.model';

export function buildCurrencyLookupMap(items: CodeLookupItem[]): Map<string, CodeLookupItem> {
  const map = new Map<string, CodeLookupItem>();
  for (const item of items) {
    const id = item.publicId?.trim().toLowerCase();
    if (id) {
      map.set(id, item);
    }
    const code = item.code?.trim().toLowerCase();
    if (code && !map.has(code)) {
      map.set(code, item);
    }
  }
  return map;
}

export function codeLookupDisplayName(
  item: Pick<CodeLookupItem, 'code' | 'nameAr' | 'nameEn'>,
  lang: string,
): string {
  const name =
    lang === 'ar'
      ? item.nameAr?.trim() || item.nameEn?.trim() || ''
      : item.nameEn?.trim() || item.nameAr?.trim() || '';
  const code = item.code?.trim();
  if (code && name) {
    return `${code} — ${name}`;
  }
  return code || name || '';
}

export function accountCurrencyDisplay(
  account: Pick<AccountChartRowDto, 'currencyCode' | 'currencyPublicId'>,
  lookupByKey: ReadonlyMap<string, CodeLookupItem>,
  lang: string,
): string | null {
  const publicId = account.currencyPublicId?.trim().toLowerCase();
  if (publicId) {
    const byId = lookupByKey.get(publicId);
    if (byId) {
      return codeLookupDisplayName(byId, lang);
    }
  }

  const code = account.currencyCode?.trim();
  if (code) {
    const byCode = lookupByKey.get(code.toLowerCase());
    if (byCode) {
      return codeLookupDisplayName(byCode, lang);
    }
    return code;
  }

  return null;
}

export function accountCurrencyCode(
  account: Pick<AccountChartRowDto, 'currencyCode' | 'currencyPublicId'>,
  lookupByKey: ReadonlyMap<string, CodeLookupItem>,
): string | null {
  const code = account.currencyCode?.trim();
  if (code) {
    return code;
  }
  const publicId = account.currencyPublicId?.trim().toLowerCase();
  if (publicId) {
    return lookupByKey.get(publicId)?.code?.trim() ?? null;
  }
  return null;
}
