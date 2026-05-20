import type { AccountChartRowDto } from '../../core/models/account.model';
import type {
  BankAccountLedgerLookupDto,
  DimensionOption,
  PartnerLedgerRowDto,
  SafeLedgerLookupDto,
} from '../../core/models/ledger-dimension.model';

export type LedgerIndex = Map<string, DimensionOption[]>;

export interface JournalLineDimensionIndexes {
  partnersByLedger: LedgerIndex;
  safesByLedger: LedgerIndex;
  banksByLedger: LedgerIndex;
}

export interface ResolvedLineDimensions {
  showPartner: boolean;
  showSafe: boolean;
  showBank: boolean;
  partnerRequired: boolean;
  safeRequired: boolean;
  bankRequired: boolean;
  partnerOptions: DimensionOption[];
  safeOptions: DimensionOption[];
  bankOptions: DimensionOption[];
  accountCurrencyPublicId: string | null;
  showLineCurrency: boolean;
  lineCurrencyLocked: boolean;
}

function normLedgerKey(id: string | null | undefined): string {
  return id?.trim().toLowerCase() ?? '';
}

function rowLabel(row: { code: string; nameAr: string; nameEn: string }, lang: string): string {
  const name = lang === 'ar' ? row.nameAr : row.nameEn;
  const code = row.code?.trim();
  if (code && name) {
    return `${code} — ${name}`;
  }
  return code || name || '';
}

function addToIndex(
  index: LedgerIndex,
  ledgerAccountPublicId: string | null,
  option: DimensionOption,
): void {
  const key = normLedgerKey(ledgerAccountPublicId);
  if (!key) {
    return;
  }
  const list = index.get(key) ?? [];
  list.push(option);
  index.set(key, list);
}

export function buildPartnersByLedger(partners: PartnerLedgerRowDto[], lang: string): LedgerIndex {
  const index: LedgerIndex = new Map();
  for (const p of partners) {
    addToIndex(index, p.ledgerAccountPublicId, {
      publicId: p.publicId,
      label: rowLabel(p, lang),
    });
  }
  return index;
}

export function buildSafesByLedger(safes: SafeLedgerLookupDto[], lang: string): LedgerIndex {
  const index: LedgerIndex = new Map();
  for (const s of safes) {
    addToIndex(index, s.ledgerAccountPublicId, {
      publicId: s.publicId,
      label: rowLabel(s, lang),
    });
  }
  return index;
}

export function buildBanksByLedger(banks: BankAccountLedgerLookupDto[], lang: string): LedgerIndex {
  const index: LedgerIndex = new Map();
  for (const b of banks) {
    addToIndex(index, b.ledgerAccountPublicId, {
      publicId: b.publicId,
      label: rowLabel(b, lang),
    });
  }
  return index;
}

export function buildJournalLineDimensionIndexes(
  partners: PartnerLedgerRowDto[],
  safes: SafeLedgerLookupDto[],
  banks: BankAccountLedgerLookupDto[],
  lang: string,
): JournalLineDimensionIndexes {
  return {
    partnersByLedger: buildPartnersByLedger(partners, lang),
    safesByLedger: buildSafesByLedger(safes, lang),
    banksByLedger: buildBanksByLedger(banks, lang),
  };
}

export function accountChartLabel(account: AccountChartRowDto, lang: string): string {
  return rowLabel(account, lang);
}

export function resolveLineDimensions(
  accountPublicId: string,
  account: AccountChartRowDto | undefined,
  baseCurrencyPublicId: string,
  indexes: JournalLineDimensionIndexes,
): ResolvedLineDimensions {
  const ledgerKey = normLedgerKey(accountPublicId);
  const partnerOptions = indexes.partnersByLedger.get(ledgerKey) ?? [];
  const safeOptions = indexes.safesByLedger.get(ledgerKey) ?? [];
  const bankOptions = indexes.banksByLedger.get(ledgerKey) ?? [];

  const accountCurrencyPublicId = account?.currencyPublicId?.trim() || null;
  const baseCur = baseCurrencyPublicId.trim();
  const lineCur = accountCurrencyPublicId ?? baseCur;
  const showLineCurrency = !!lineCur && lineCur !== baseCur;
  const lineCurrencyLocked = !!accountCurrencyPublicId;

  return {
    showPartner: partnerOptions.length > 0,
    showSafe: safeOptions.length > 0,
    showBank: bankOptions.length > 0,
    partnerRequired: partnerOptions.length > 0,
    safeRequired: safeOptions.length > 0,
    bankRequired: bankOptions.length > 0,
    partnerOptions,
    safeOptions,
    bankOptions,
    accountCurrencyPublicId,
    showLineCurrency,
    lineCurrencyLocked,
  };
}

export function isGuidLike(value: string | null | undefined): boolean {
  const s = value?.trim() ?? '';
  return s.length >= 32 && s.includes('-');
}

/** Clears dimension ids that are invalid for the newly selected account. */
export function pruneLineDimensionsForAccount(
  resolved: ResolvedLineDimensions,
  current: {
    partnerPublicId: string;
    safePublicId: string;
    bankAccountPublicId: string;
  },
): { partnerPublicId: string; safePublicId: string; bankAccountPublicId: string } {
  const partnerOk =
    !resolved.showPartner ||
    resolved.partnerOptions.some((o) => o.publicId === current.partnerPublicId);
  const safeOk =
    !resolved.showSafe || resolved.safeOptions.some((o) => o.publicId === current.safePublicId);
  const bankOk =
    !resolved.showBank ||
    resolved.bankOptions.some((o) => o.publicId === current.bankAccountPublicId);

  let partnerPublicId = partnerOk ? current.partnerPublicId : '';
  let safePublicId = safeOk ? current.safePublicId : '';
  let bankAccountPublicId = bankOk ? current.bankAccountPublicId : '';

  if (resolved.showPartner && resolved.partnerOptions.length === 1 && !partnerPublicId) {
    partnerPublicId = resolved.partnerOptions[0].publicId;
  }
  if (resolved.showSafe && resolved.safeOptions.length === 1 && !safePublicId) {
    safePublicId = resolved.safeOptions[0].publicId;
  }
  if (resolved.showBank && resolved.bankOptions.length === 1 && !bankAccountPublicId) {
    bankAccountPublicId = resolved.bankOptions[0].publicId;
  }

  return { partnerPublicId, safePublicId, bankAccountPublicId };
}

export function lineDimensionsValid(
  resolved: ResolvedLineDimensions,
  line: { partnerPublicId: string; safePublicId: string; bankAccountPublicId: string },
): boolean {
  if (resolved.partnerRequired && !line.partnerPublicId.trim()) {
    return false;
  }
  if (resolved.safeRequired && !line.safePublicId.trim()) {
    return false;
  }
  if (resolved.bankRequired && !line.bankAccountPublicId.trim()) {
    return false;
  }
  return true;
}

export function hasAnyLineDimensionColumns(indexes: JournalLineDimensionIndexes): {
  partner: boolean;
  safe: boolean;
  bank: boolean;
} {
  return {
    partner: indexes.partnersByLedger.size > 0,
    safe: indexes.safesByLedger.size > 0,
    bank: indexes.banksByLedger.size > 0,
  };
}
