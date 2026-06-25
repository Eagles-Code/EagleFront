import {
  TreasuryTransactionType,
  type TransactionDetailDto,
  type TreasuryTransactionTypeValue,
} from '../../core/models/transaction.model';

export type TransferKind =
  | 'safeToSafe'
  | 'bankToSafe'
  | 'safeToBank'
  | 'bankToBank'
  | 'walletToSafe'
  | 'safeToWallet'
  | 'bankToWallet'
  | 'walletToBank'
  | 'walletToWallet';

export const TRANSFER_KINDS: TransferKind[] = [
  'safeToSafe',
  'bankToSafe',
  'safeToBank',
  'bankToBank',
  'walletToSafe',
  'safeToWallet',
  'bankToWallet',
  'walletToBank',
  'walletToWallet',
];

export interface TransferInstrumentSelection {
  safePublicId: string | null;
  bankAccountPublicId: string | null;
  electronicWalletPublicId: string | null;
  targetSafePublicId: string | null;
  targetBankAccountPublicId: string | null;
  targetElectronicWalletPublicId: string | null;
}

export interface TransferFormValues {
  transferKind: TransferKind;
  fromSafePublicId: string;
  fromBankPublicId: string;
  fromWalletPublicId: string;
  toSafePublicId: string;
  toBankPublicId: string;
  toWalletPublicId: string;
}

export function transferKindLabelKey(kind: TransferKind): string {
  return `addEditTransaction.transferKind.${kind}`;
}

export function resolveApiTransactionTypeFromTransfer(kind: TransferKind): TreasuryTransactionTypeValue {
  switch (kind) {
    case 'safeToSafe':
      return TreasuryTransactionType.TransferBetweenSafes;
    case 'bankToBank':
      return TreasuryTransactionType.TransferBetweenBanks;
    case 'safeToBank':
      return TreasuryTransactionType.SafeToBank;
    case 'bankToSafe':
      return TreasuryTransactionType.BankToSafe;
    case 'walletToSafe':
      return TreasuryTransactionType.WalletToSafe;
    case 'safeToWallet':
      return TreasuryTransactionType.SafeToWallet;
    case 'bankToWallet':
      return TreasuryTransactionType.BankToWallet;
    case 'walletToBank':
      return TreasuryTransactionType.WalletToBank;
    case 'walletToWallet':
      return TreasuryTransactionType.WalletToWallet;
  }
}

export function mapTransferFormToInstruments(values: TransferFormValues): TransferInstrumentSelection {
  const fromSafe = values.fromSafePublicId.trim() || null;
  const fromBank = values.fromBankPublicId.trim() || null;
  const fromWallet = values.fromWalletPublicId.trim() || null;
  const toSafe = values.toSafePublicId.trim() || null;
  const toBank = values.toBankPublicId.trim() || null;
  const toWallet = values.toWalletPublicId.trim() || null;

  switch (values.transferKind) {
    case 'safeToSafe':
      return {
        safePublicId: fromSafe,
        bankAccountPublicId: null,
        electronicWalletPublicId: null,
        targetSafePublicId: toSafe,
        targetBankAccountPublicId: null,
        targetElectronicWalletPublicId: null,
      };
    case 'bankToBank':
      return {
        safePublicId: null,
        bankAccountPublicId: fromBank,
        electronicWalletPublicId: null,
        targetSafePublicId: null,
        targetBankAccountPublicId: toBank,
        targetElectronicWalletPublicId: null,
      };
    case 'safeToBank':
      return {
        safePublicId: fromSafe,
        bankAccountPublicId: toBank,
        electronicWalletPublicId: null,
        targetSafePublicId: null,
        targetBankAccountPublicId: null,
        targetElectronicWalletPublicId: null,
      };
    case 'bankToSafe':
      return {
        safePublicId: toSafe,
        bankAccountPublicId: fromBank,
        electronicWalletPublicId: null,
        targetSafePublicId: null,
        targetBankAccountPublicId: null,
        targetElectronicWalletPublicId: null,
      };
    case 'walletToSafe':
      return {
        safePublicId: toSafe,
        bankAccountPublicId: null,
        electronicWalletPublicId: fromWallet,
        targetSafePublicId: null,
        targetBankAccountPublicId: null,
        targetElectronicWalletPublicId: null,
      };
    case 'safeToWallet':
      return {
        safePublicId: fromSafe,
        bankAccountPublicId: null,
        electronicWalletPublicId: toWallet,
        targetSafePublicId: null,
        targetBankAccountPublicId: null,
        targetElectronicWalletPublicId: null,
      };
    case 'bankToWallet':
      return {
        safePublicId: null,
        bankAccountPublicId: fromBank,
        electronicWalletPublicId: toWallet,
        targetSafePublicId: null,
        targetBankAccountPublicId: null,
        targetElectronicWalletPublicId: null,
      };
    case 'walletToBank':
      return {
        safePublicId: null,
        bankAccountPublicId: toBank,
        electronicWalletPublicId: fromWallet,
        targetSafePublicId: null,
        targetBankAccountPublicId: null,
        targetElectronicWalletPublicId: null,
      };
    case 'walletToWallet':
      return {
        safePublicId: null,
        bankAccountPublicId: null,
        electronicWalletPublicId: fromWallet,
        targetSafePublicId: null,
        targetBankAccountPublicId: null,
        targetElectronicWalletPublicId: toWallet,
      };
  }
}

export function inferTransferKindFromDetail(d: TransactionDetailDto): TransferKind | null {
  const byType = inferTransferKindFromTransactionType(d.transactionType);
  if (byType) {
    return byType;
  }
  return inferTransferKindFromInstrumentFields(d);
}

function inferTransferKindFromTransactionType(
  type: TreasuryTransactionTypeValue,
): TransferKind | null {
  switch (type) {
    case TreasuryTransactionType.TransferBetweenSafes:
      return 'safeToSafe';
    case TreasuryTransactionType.TransferBetweenBanks:
      return 'bankToBank';
    case TreasuryTransactionType.SafeToBank:
      return 'safeToBank';
    case TreasuryTransactionType.BankToSafe:
      return 'bankToSafe';
    case TreasuryTransactionType.WalletToSafe:
      return 'walletToSafe';
    case TreasuryTransactionType.SafeToWallet:
      return 'safeToWallet';
    case TreasuryTransactionType.BankToWallet:
      return 'bankToWallet';
    case TreasuryTransactionType.WalletToBank:
      return 'walletToBank';
    case TreasuryTransactionType.WalletToWallet:
      return 'walletToWallet';
    default:
      return null;
  }
}

function inferTransferKindFromInstrumentFields(d: TransactionDetailDto): TransferKind | null {
  const safe = d.safePublicId?.trim() || null;
  const bank = d.bankAccountPublicId?.trim() || null;
  const wallet = d.electronicWalletPublicId?.trim() || null;
  const targetSafe = d.targetSafePublicId?.trim() || null;
  const targetBank = d.targetBankAccountPublicId?.trim() || null;
  const targetWallet = d.targetElectronicWalletPublicId?.trim() || null;

  if (safe && targetSafe) {
    return 'safeToSafe';
  }
  if (bank && targetBank && !safe && !wallet && !targetSafe && !targetWallet) {
    return 'bankToBank';
  }
  if (wallet && targetWallet && !safe && !bank && !targetSafe && !targetBank) {
    return 'walletToWallet';
  }
  if (wallet && safe && !targetSafe && !targetBank && !targetWallet) {
    return 'walletToSafe';
  }
  if (safe && wallet && !targetSafe && !targetBank && !targetWallet) {
    return 'safeToWallet';
  }
  if (bank && wallet && !safe && !targetSafe && !targetBank) {
    return 'bankToWallet';
  }
  if (wallet && bank && !safe && !targetSafe && !targetWallet) {
    return 'walletToBank';
  }
  return null;
}

export function transferFormFromDetail(
  d: TransactionDetailDto,
  kind: TransferKind,
): TransferFormValues {
  const base: TransferFormValues = {
    transferKind: kind,
    fromSafePublicId: '',
    fromBankPublicId: '',
    fromWalletPublicId: '',
    toSafePublicId: '',
    toBankPublicId: '',
    toWalletPublicId: '',
  };

  switch (kind) {
    case 'safeToSafe':
      return {
        ...base,
        fromSafePublicId: d.safePublicId ?? '',
        toSafePublicId: d.targetSafePublicId ?? '',
      };
    case 'bankToBank':
      return {
        ...base,
        fromBankPublicId: d.bankAccountPublicId ?? '',
        toBankPublicId: d.targetBankAccountPublicId ?? '',
      };
    case 'safeToBank':
      return {
        ...base,
        fromSafePublicId: d.safePublicId ?? '',
        toBankPublicId: d.bankAccountPublicId ?? '',
      };
    case 'bankToSafe':
      return {
        ...base,
        fromBankPublicId: d.bankAccountPublicId ?? '',
        toSafePublicId: d.safePublicId ?? '',
      };
    case 'walletToSafe':
      return {
        ...base,
        fromWalletPublicId: d.electronicWalletPublicId ?? '',
        toSafePublicId: d.safePublicId ?? '',
      };
    case 'safeToWallet':
      return {
        ...base,
        fromSafePublicId: d.safePublicId ?? '',
        toWalletPublicId: d.electronicWalletPublicId ?? '',
      };
    case 'bankToWallet':
      return {
        ...base,
        fromBankPublicId: d.bankAccountPublicId ?? '',
        toWalletPublicId: d.electronicWalletPublicId ?? '',
      };
    case 'walletToBank':
      return {
        ...base,
        fromWalletPublicId: d.electronicWalletPublicId ?? '',
        toBankPublicId: d.bankAccountPublicId ?? '',
      };
    case 'walletToWallet':
      return {
        ...base,
        fromWalletPublicId: d.electronicWalletPublicId ?? '',
        toWalletPublicId: d.targetElectronicWalletPublicId ?? '',
      };
  }
}

export function validateTransferForm(values: TransferFormValues): boolean {
  const instruments = mapTransferFormToInstruments(values);
  switch (values.transferKind) {
    case 'safeToSafe':
      return !!instruments.safePublicId && !!instruments.targetSafePublicId;
    case 'bankToBank':
      return !!instruments.bankAccountPublicId && !!instruments.targetBankAccountPublicId;
    case 'safeToBank':
      return !!instruments.safePublicId && !!instruments.bankAccountPublicId;
    case 'bankToSafe':
      return !!instruments.safePublicId && !!instruments.bankAccountPublicId;
    case 'walletToSafe':
      return !!instruments.electronicWalletPublicId && !!instruments.safePublicId;
    case 'safeToWallet':
      return !!instruments.safePublicId && !!instruments.electronicWalletPublicId;
    case 'bankToWallet':
      return !!instruments.bankAccountPublicId && !!instruments.electronicWalletPublicId;
    case 'walletToBank':
      return !!instruments.electronicWalletPublicId && !!instruments.bankAccountPublicId;
    case 'walletToWallet':
      return !!instruments.electronicWalletPublicId && !!instruments.targetElectronicWalletPublicId;
  }
}
