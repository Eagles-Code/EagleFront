import type { I18nService } from '../../core/i18n/i18n.service';
import type { LocaleId } from '../../core/i18n/locale.util';
import type { PartnerLookupItem } from '../../core/models/partner.model';
import {
  TreasuryTransactionType,
  type TransactionDetailDto,
  type TreasuryTransactionTypeValue,
} from '../../core/models/transaction.model';
import type {
  BankAccountLedgerLookupDto,
  ElectronicWalletLedgerLookupDto,
  SafeLedgerLookupDto,
} from '../../core/models/ledger-dimension.model';
import {
  inferTransferKindFromDetail,
  transferFormFromDetail,
  type TransferKind,
} from './transfer.util';

export interface TransactionPartyLabelMaps {
  safeLabel(publicId: string | null | undefined): string;
  bankLabel(publicId: string | null | undefined): string;
  walletLabel(publicId: string | null | undefined): string;
  partnerLabel(publicId: string | null | undefined): string;
}

export interface TransactionPrintParties {
  fromParty: string;
  toParty: string;
}

interface InstrumentIds {
  safePublicId: string | null;
  bankAccountPublicId: string | null;
  electronicWalletPublicId: string | null;
}

export function buildTransactionPartyLabelMaps(
  lang: LocaleId,
  safes: SafeLedgerLookupDto[],
  banks: BankAccountLedgerLookupDto[],
  wallets: ElectronicWalletLedgerLookupDto[],
  partners: PartnerLookupItem[],
): TransactionPartyLabelMaps {
  const safeMap = new Map(safes.map((s) => [s.publicId, formatInstrumentLabel(s, lang)]));
  const bankMap = new Map(banks.map((b) => [b.publicId, formatInstrumentLabel(b, lang)]));
  const walletMap = new Map(wallets.map((w) => [w.publicId, formatInstrumentLabel(w, lang)]));
  const partnerMap = new Map(
    partners.map((p) => [
      p.publicId,
      lang === 'en' ? p.nameEn || p.nameAr : p.nameAr || p.nameEn,
    ]),
  );

  const pick = (map: Map<string, string>, id: string | null | undefined): string =>
    id && map.get(id) ? map.get(id)! : '—';

  return {
    safeLabel: (id) => pick(safeMap, id),
    bankLabel: (id) => pick(bankMap, id),
    walletLabel: (id) => pick(walletMap, id),
    partnerLabel: (id) => pick(partnerMap, id),
  };
}

function formatInstrumentLabel(
  row: { code: string; nameAr: string; nameEn: string },
  lang: LocaleId,
): string {
  const name = lang === 'en' ? row.nameEn || row.nameAr : row.nameAr || row.nameEn;
  return row.code ? `${row.code} — ${name}` : name;
}

function labelFromInstrumentIds(ids: InstrumentIds, labels: TransactionPartyLabelMaps): string {
  if (ids.safePublicId) {
    return labels.safeLabel(ids.safePublicId);
  }
  if (ids.bankAccountPublicId) {
    return labels.bankLabel(ids.bankAccountPublicId);
  }
  if (ids.electronicWalletPublicId) {
    return labels.walletLabel(ids.electronicWalletPublicId);
  }
  return '—';
}

function transferPartyInstrumentIds(
  d: TransactionDetailDto,
  kind: TransferKind,
  side: 'from' | 'to',
): InstrumentIds {
  const form = transferFormFromDetail(d, kind);
  if (side === 'from') {
    return {
      safePublicId: form.fromSafePublicId.trim() || null,
      bankAccountPublicId: form.fromBankPublicId.trim() || null,
      electronicWalletPublicId: form.fromWalletPublicId.trim() || null,
    };
  }
  return {
    safePublicId: form.toSafePublicId.trim() || null,
    bankAccountPublicId: form.toBankPublicId.trim() || null,
    electronicWalletPublicId: form.toWalletPublicId.trim() || null,
  };
}

function primaryInstrumentIds(d: TransactionDetailDto): InstrumentIds {
  return {
    safePublicId: d.safePublicId?.trim() || null,
    bankAccountPublicId: d.bankAccountPublicId?.trim() || null,
    electronicWalletPublicId: d.electronicWalletPublicId?.trim() || null,
  };
}

const RECEIPT_TYPES: TreasuryTransactionTypeValue[] = [
  TreasuryTransactionType.CashReceipt,
  TreasuryTransactionType.CustomerCollection,
  TreasuryTransactionType.BankDeposit,
  TreasuryTransactionType.Income,
  TreasuryTransactionType.OpeningBalance,
];

const PAYMENT_TYPES: TreasuryTransactionTypeValue[] = [
  TreasuryTransactionType.CashPayment,
  TreasuryTransactionType.SupplierPayment,
  TreasuryTransactionType.BankWithdraw,
  TreasuryTransactionType.Expense,
];

export function resolveTransactionPrintParties(
  detail: TransactionDetailDto,
  labels: TransactionPartyLabelMaps,
  i18n: I18nService,
): TransactionPrintParties {
  const external = i18n.translate('addEditTransaction.printPartyExternal');
  const partner = detail.partnerPublicId ? labels.partnerLabel(detail.partnerPublicId) : null;
  const instrument = primaryInstrumentIds(detail);
  const instrumentLabel = labelFromInstrumentIds(instrument, labels);

  const transferKind = inferTransferKindFromDetail(detail);
  if (transferKind) {
    return {
      fromParty: labelFromInstrumentIds(transferPartyInstrumentIds(detail, transferKind, 'from'), labels),
      toParty: labelFromInstrumentIds(transferPartyInstrumentIds(detail, transferKind, 'to'), labels),
    };
  }

  if (RECEIPT_TYPES.includes(detail.transactionType)) {
    return {
      fromParty: partner ?? external,
      toParty: instrumentLabel,
    };
  }

  if (PAYMENT_TYPES.includes(detail.transactionType)) {
    return {
      fromParty: instrumentLabel,
      toParty: partner ?? external,
    };
  }

  if (detail.transactionType === TreasuryTransactionType.Adjustment) {
    return {
      fromParty: instrumentLabel,
      toParty: i18n.translate('addEditTransaction.printPartyAdjustment'),
    };
  }

  return {
    fromParty: partner ?? external,
    toParty: instrumentLabel,
  };
}
