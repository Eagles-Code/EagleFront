export const NoteInstrumentDirection = {
  Receivable: 1,
  Payable: 2,
} as const;

export type NoteInstrumentDirectionValue =
  (typeof NoteInstrumentDirection)[keyof typeof NoteInstrumentDirection];

export const NoteInstrumentStatus = {
  Outstanding: 1,
  Deposited: 2,
  Collected: 3,
  Paid: 4,
  Cancelled: 5,
  Bounced: 6,
} as const;

export type NoteInstrumentStatusValue =
  (typeof NoteInstrumentStatus)[keyof typeof NoteInstrumentStatus];

/** `GET /api/treasury/cheques` row */
export interface ChequeListItemDto {
  publicId: string;
  instrumentNumber: string;
  direction: NoteInstrumentDirectionValue | string;
  status: NoteInstrumentStatusValue | string;
  amount: number;
  currencyPublicId: string;
  issueDate: string;
  bankAccountPublicId: string;
  bankAccountNameAr: string | null;
  bankAccountNameEn?: string | null;
  partnerNameAr: string | null;
  partnerNameEn?: string | null;
}

/** `GET /api/treasury/cheques/{publicId}` */
export interface ChequeDetailDto extends ChequeListItemDto {
  exchangeRate: number;
  partnerPublicId: string | null;
  referenceEntityType: string | null;
  referenceEntityId: number | null;
  originJournalEntryPublicId: string | null;
  settlementJournalEntryPublicId: string | null;
}

export interface ChequesListQuery {
  pageNumber: number;
  pageSize: number;
  direction?: NoteInstrumentDirectionValue | null;
  status?: NoteInstrumentStatusValue | null;
  fromUtc?: string | null;
  toUtc?: string | null;
}

export interface ChequeSettlementPayload {
  bankAccountPublicId: string;
  settlementDate: string;
}
