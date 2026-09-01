export const LeadSourceType = {
  Website: 1,
  Referral: 2,
  ColdCall: 3,
  SocialMedia: 4,
  Exhibition: 5,
  EmailCampaign: 6,
  Advertisement: 7,
  Other: 99,
} as const;

export type LeadSourceTypeValue = (typeof LeadSourceType)[keyof typeof LeadSourceType];

export const LeadStatus = {
  New: 1,
  Contacted: 2,
  Qualified: 3,
  Converted: 4,
  Lost: 5,
} as const;

export type LeadStatusValue = (typeof LeadStatus)[keyof typeof LeadStatus];

export const CrmActivityPriority = {
  Low: 1,
  Medium: 2,
  High: 3,
} as const;

export type CrmActivityPriorityValue = (typeof CrmActivityPriority)[keyof typeof CrmActivityPriority];

export interface LeadListItemDto {
  publicId: string;
  code: string;
  nameAr: string;
  nameEn: string;
  phone: string | null;
  email: string | null;
  sourceType: LeadSourceTypeValue;
  status: LeadStatusValue;
  ownerSalesRepresentativePublicId: string | null;
  expectedValue: number | null;
  priority: CrmActivityPriorityValue | null;
  nextFollowUpDate: string | null;
  createdAt: string | null;
}

export interface LeadDetailDto extends LeadListItemDto {
  ownerSalesRepresentativeNameEn: string | null;
  lostReason: string | null;
  convertedPartnerPublicId: string | null;
  notes: string | null;
  tags: string | null;
  firstContactDate: string | null;
  lastContactDate: string | null;
  updatedAt: string | null;
  rowVersion: string | null;
}

export interface LeadsListQuery {
  pageNumber: number;
  pageSize: number;
  search?: string | null;
  status?: LeadStatusValue | null;
  sourceType?: LeadSourceTypeValue | null;
  ownerSalesRepresentativePublicId?: string | null;
  followUpFromUtc?: string | null;
  followUpToUtc?: string | null;
}

export interface LeadCreatePayload {
  nameAr: string;
  nameEn: string;
  phone?: string | null;
  email?: string | null;
  sourceType: LeadSourceTypeValue;
  ownerSalesRepresentativePublicId?: string | null;
  expectedValue?: number | null;
  notes?: string | null;
  priority?: CrmActivityPriorityValue | null;
  tags?: string | null;
  firstContactDate?: string | null;
  lastContactDate?: string | null;
  nextFollowUpDate?: string | null;
}

export interface LeadUpdatePayload extends LeadCreatePayload {
  rowVersion?: string | null;
}

export interface ConvertLeadPayload {
  createNewPartner: boolean;
  existingPartnerPublicId?: string | null;
  partnerType?: number | null;
  nameAr?: string | null;
  nameEn?: string | null;
  countryPublicId?: string | null;
  ledgerAccountPublicId?: string | null;
  ledgerCurrencyPublicId?: string | null;
  creditLimit?: number | null;
  openingBalance?: number | null;
  openingBalanceType?: number | null;
  openingBalanceDate?: string | null;
}

export interface CrmTimelineActivityItemDto {
  publicId: string;
  activityType: number;
  subject: string;
  dueDate: string | null;
  completedDate: string | null;
  isCompleted: boolean;
  priority: CrmActivityPriorityValue;
  outcome: string | null;
  createdAt: string | null;
}

export interface CrmTimelineAuditItemDto {
  publicId: string;
  actionCode: string;
  oldValuesJson: string | null;
  newValuesJson: string | null;
  createdAt: string | null;
  userName: string | null;
}

export interface LeadTimelineDto {
  activities: CrmTimelineActivityItemDto[];
  auditEvents: CrmTimelineAuditItemDto[];
}
