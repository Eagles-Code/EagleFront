/** `JournalEntryStatus` — docs/05-ACCOUNTING §6 */
export enum JournalEntryStatus {
  Draft = 1,
  Posted = 2,
  Reversed = 3,
  Cancelled = 4,
}

/** Matches backend `JournalEntryPurpose` (subset used by UI). */
export enum JournalEntryPurpose {
  None = 0,
  Reversal = 1,
}

export interface JournalEntryListItemDto {
  publicId: string;
  documentNo: string;
  branchPublicId: string;
  entryDate: string;
  status: JournalEntryStatus;
  entryPurpose: JournalEntryPurpose;
  hasReversalEntry?: boolean;
  totalDebit: number;
  totalCredit: number;
}

export interface JournalEntryLineDetailDto {
  publicId: string;
  accountPublicId: string;
  accountCode: string;
  accountNameAr: string;
  accountNameEn: string;
  debit: number;
  credit: number;
  currencyPublicId: string;
  currencyCode: string | null;
  exchangeRate: number;
  partnerPublicId: string | null;
  safePublicId: string | null;
  bankAccountPublicId: string | null;
  costCenterPublicId: string | null;
}

export interface JournalEntryDetailDto {
  publicId: string;
  documentNo: string;
  branchPublicId: string;
  entryDate: string;
  status: JournalEntryStatus;
  /** System-populated source document type (e.g. treasury transaction). */
  referenceEntityType: string | null;
  /** System-populated source reference (PublicId or legacy id as string). */
  referenceEntityId: string | null;
  /** PublicId of the original entry when this row is a reversal. */
  reversedEntryPublicId: string | null;
  /** PublicId of the posted reversal entry when this original was reversed. */
  reversalEntryPublicId: string | null;
  entryPurpose: JournalEntryPurpose;
  notesAr?: string | null;
  notesEn?: string | null;
  lines: JournalEntryLineDetailDto[];
}

export interface JournalEntryLineInput {
  accountPublicId: string;
  debit: number;
  credit: number;
  currencyPublicId: string;
  exchangeRate: number;
  partnerPublicId?: string | null;
  safePublicId?: string | null;
  bankAccountPublicId?: string | null;
  costCenterPublicId?: string | null;
}

export interface JournalEntryUpsertPayload {
  branchPublicId: string;
  entryDate: string;
  lines: JournalEntryLineInput[];
}

export interface JournalEntriesListQuery {
  pageNumber: number;
  pageSize: number;
  search?: string;
  sortBy?: string;
  descending?: boolean;
  branchPublicId?: string;
  status?: JournalEntryStatus;
  fromDate?: string;
  toDate?: string;
}
