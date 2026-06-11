import { HttpErrorResponse } from '@angular/common/http';
import type { AuthService } from '../../core/auth/auth.service';
import { JOURNAL_ENTRY_PERMISSIONS } from '../../core/accounting/journal-entry-permissions';
import { ApiBusinessError } from '../../core/errors/api-business.error';
import { I18nService } from '../../core/i18n/i18n.service';
import {
  JournalEntryStatus,
  JournalEntryPurpose,
  type JournalEntryDetailDto,
} from '../../core/models/journal-entry.model';
import type { BranchLookupItem } from '../../core/models/branch-lookup.model';
import type { AccountLookupDto } from '../../core/models/account.model';
import type { CostCenterLookupDto } from '../../core/models/cost-center.model';
import type { CodeLookupItem } from '../../core/models/code-lookup.model';
import type { DimensionOption } from '../../core/models/ledger-dimension.model';

export function journalEntryStatusKey(status: JournalEntryStatus): string {
  return `journalEntryManagement.status.${status}`;
}

export function journalEntryPurposeLabelKey(purpose: JournalEntryPurpose): string | null {
  if (purpose === JournalEntryPurpose.Reversal) {
    return 'journalEntryShared.entryPurposeReversal';
  }
  return null;
}

export function journalEntryDetailsStatusKey(status: JournalEntryStatus): string {
  return `journalEntryDetails.status.${status}`;
}

export function branchLookupLabel(branch: BranchLookupItem | undefined, lang: string): string {
  if (!branch) {
    return '—';
  }
  const name = lang === 'ar' ? branch.nameAr : branch.nameEn;
  return name?.trim() || branch.code || '—';
}

export function accountLookupLabel(account: AccountLookupDto | undefined, lang: string): string {
  if (!account) {
    return '';
  }
  const name = lang === 'ar' ? account.nameAr : account.nameEn;
  const code = account.code?.trim();
  if (code && name) {
    return `${code} — ${name}`;
  }
  return code || name || '';
}

export function costCenterLookupLabel(cc: CostCenterLookupDto | undefined, lang: string): string {
  if (!cc) {
    return '';
  }
  const name = lang === 'ar' ? cc.nameAr : cc.nameEn;
  return name?.trim() || cc.code || '—';
}

export function currencyLookupLabel(currency: CodeLookupItem | undefined): string {
  if (!currency) {
    return '—';
  }
  return currency.code?.trim() || currency.nameEn || currency.nameAr || '—';
}

export function dimensionOptionLabel(
  options: DimensionOption[],
  publicId: string | null | undefined,
): string {
  if (!publicId?.trim()) {
    return '—';
  }
  return options.find((o) => o.publicId === publicId)?.label ?? '—';
}

export function currencyPublicIdLabel(
  currencies: CodeLookupItem[],
  currencyPublicId: string | null | undefined,
  fallbackCode: string | null | undefined,
): string {
  if (fallbackCode?.trim()) {
    return fallbackCode.trim();
  }
  const id = currencyPublicId?.trim();
  if (!id) {
    return '—';
  }
  const c = currencies.find((x) => x.publicId === id);
  return currencyLookupLabel(c);
}

export function formatJournalEntryDate(iso: string, lang: string): string {
  if (!iso?.trim()) {
    return '—';
  }
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) {
    return iso;
  }
  return d.toLocaleDateString(lang === 'ar' ? 'ar-EG' : 'en-GB', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

export function toApiDateTime(dateValue: string): string {
  const trimmed = dateValue.trim();
  if (!trimmed) {
    return trimmed;
  }
  if (trimmed.includes('T')) {
    return trimmed;
  }
  return `${trimmed}T00:00:00`;
}

/** Local calendar date for `<input type="date">` (today). */
export function todayInputDateValue(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function toInputDateValue(iso: string): string {
  if (!iso?.trim()) {
    return '';
  }
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) {
    return iso.slice(0, 10);
  }
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function roundMoney(n: number): number {
  return Math.round(n * 100) / 100;
}

export function mapApiErrorKey(code: string | null | undefined, prefix: string): string | null {
  if (!code?.trim()) {
    return null;
  }
  const normalized = code.replace(/\./g, '_');
  return `${prefix}.errors.${normalized}`;
}

type JournalErrorPrefix = 'journalEntryManagement' | 'journalEntryForm' | 'journalEntryDetails';

const JOURNAL_SHARED_ERROR_PREFIX = 'journalEntryShared';

function translateJournalApiErrorCode(
  code: string | null | undefined,
  i18n: I18nService,
  prefix: JournalErrorPrefix,
): string | null {
  if (!code?.trim()) {
    return null;
  }
  for (const errorPrefix of [prefix, JOURNAL_SHARED_ERROR_PREFIX]) {
    const key = mapApiErrorKey(code, errorPrefix);
    if (!key) {
      continue;
    }
    const t = i18n.translate(key);
    if (t !== key) {
      return t;
    }
  }
  return null;
}

export function journalLineHasTreasuryInstrument(line: {
  safePublicId?: string | null;
  bankAccountPublicId?: string | null;
}): boolean {
  return !!(line.safePublicId?.trim() || line.bankAccountPublicId?.trim());
}

export function canReverseJournalEntry(entry: {
  status: JournalEntryStatus;
  entryPurpose?: JournalEntryPurpose;
  hasReversalEntry?: boolean;
  reversalEntryPublicId?: string | null;
}): boolean {
  const hasReversal = entry.hasReversalEntry || !!entry.reversalEntryPublicId?.trim();
  return (
    entry.status === JournalEntryStatus.Posted &&
    (entry.entryPurpose ?? JournalEntryPurpose.None) !== JournalEntryPurpose.Reversal &&
    !hasReversal
  );
}

export function formatJournalEntryApiError(
  err: unknown,
  i18n: I18nService,
  auth: AuthService,
  prefix: JournalErrorPrefix,
  viewPermission: string = JOURNAL_ENTRY_PERMISSIONS.view,
): string {
  if (auth.needsReloginForApiPermission(viewPermission)) {
    return i18n.translate(`${prefix}.staleSessionRelogin`);
  }
  if (err instanceof HttpErrorResponse) {
    if (err.status === 401) {
      return i18n.translate(`${prefix}.sessionUnauthorized`);
    }
    if (err.status === 403) {
      return i18n.translate(`${prefix}.sessionForbidden`);
    }
  }
  if (err instanceof ApiBusinessError) {
    const translated = translateJournalApiErrorCode(err.errors?.[0] ?? err.message, i18n, prefix);
    if (translated) {
      return translated;
    }
    return err.message;
  }
  if (err instanceof HttpErrorResponse && err.status === 403) {
    return i18n.translate(`${prefix}.errorForbidden`);
  }
  return err instanceof Error ? err.message : String(err);
}

export interface JournalPrintColumnFlags {
  currency: boolean;
  exchangeRate: boolean;
  partner: boolean;
  safe: boolean;
  bank: boolean;
}

export function journalPrintColumnFlags(detail: JournalEntryDetailDto): JournalPrintColumnFlags {
  const lines = detail.lines;
  return {
    currency: lines.some((l) => !!(l.currencyCode?.trim() || l.currencyPublicId)),
    exchangeRate: lines.some((l) => l.exchangeRate !== 1),
    partner: lines.some((l) => !!l.partnerPublicId),
    safe: lines.some((l) => !!l.safePublicId),
    bank: lines.some((l) => !!l.bankAccountPublicId),
  };
}
