/** `SequenceResetPolicy` — docs/02-CORE-SETUP §9 */
export const SequenceResetPolicy = {
  None: 1,
  Yearly: 2,
  Monthly: 3,
} as const;

export type SequenceResetPolicyValue = (typeof SequenceResetPolicy)[keyof typeof SequenceResetPolicy];

/** API uses JsonStringEnumConverter — send PascalCase names, not numeric values. */
export const SEQUENCE_RESET_POLICY_API_NAME: Record<SequenceResetPolicyValue, string> = {
  [SequenceResetPolicy.None]: 'None',
  [SequenceResetPolicy.Yearly]: 'Yearly',
  [SequenceResetPolicy.Monthly]: 'Monthly',
};

/** `GET /api/sequences` row / detail */
export interface SequenceListItemDto {
  publicId: string;
  code: string;
  nameAr: string;
  nameEn: string;
  entityName: string;
  branchPublicId: string | null;
  branchCode: string | null;
  year: number | null;
  month: number | null;
  currentValue: number;
  incrementBy: number;
  paddingLength: number;
  resetPolicy: SequenceResetPolicyValue;
  isActive: boolean;
}

export type SequenceDetailDto = SequenceListItemDto;

/** `GET /api/sequences/lookup` */
export interface SequenceLookupItem {
  publicId: string;
  code: string;
  nameAr: string;
  nameEn: string;
  entityName: string;
  branchPublicId: string | null;
}

/** `GET /api/sequences/entities` */
export interface SequenceEntityLookupItem {
  entityName: string;
  nameAr: string;
  nameEn: string;
}

export interface SequencesListQuery {
  pageNumber: number;
  pageSize: number;
  search?: string | null;
  sortBy?: string | null;
  descending?: boolean;
  includeInactive?: boolean;
}

export interface SequencesLookupQuery {
  includeInactive?: boolean;
}

export interface SequenceCreatePayload {
  code: string;
  nameAr: string;
  nameEn: string;
  entityName: string;
  branchPublicId?: string | null;
  year?: number | null;
  month?: number | null;
  currentValue: number;
  incrementBy: number;
  paddingLength: number;
  resetPolicy: SequenceResetPolicyValue;
}

export interface SequenceUpdatePayload extends SequenceCreatePayload {
  isActive: boolean;
}
