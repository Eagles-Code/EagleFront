/** `JournalEntryStatus` — docs/05-ACCOUNTING §6 */
export enum JournalEntryStatus {
  Draft = 1,
  Posted = 2,
  Reversed = 3,
  Cancelled = 4,
}

export interface JournalEntryListItemDto {
  publicId: string;
  documentNo: string;
  branchPublicId: string;
  entryDate: string;
  status: JournalEntryStatus;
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
  referenceEntityType: string | null;
  referenceEntityId: number | null;
  reversedEntryId: number | null;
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
