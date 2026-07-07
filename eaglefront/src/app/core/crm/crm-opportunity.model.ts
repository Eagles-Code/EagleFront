import type { CrmTimelineActivityItemDto, CrmTimelineAuditItemDto } from './crm-lead.model';

export const OpportunityStatus = {
  Open: 1,
  Won: 2,
  Lost: 3,
} as const;

export type OpportunityStatusValue = (typeof OpportunityStatus)[keyof typeof OpportunityStatus];

export interface OpportunityListItemDto {
  publicId: string;
  code: string;
  title: string;
  partnerPublicId: string;
  partnerNameAr: string;
  partnerNameEn: string;
  ownerSalesRepresentativePublicId: string | null;
  ownerSalesRepresentativeNameAr: string | null;
  ownerSalesRepresentativeNameEn: string | null;
  pipelineStagePublicId: string;
  pipelineStageNameAr: string;
  pipelineStageNameEn: string;
  expectedCloseDate: string | null;
  estimatedValue: number;
  probability: number;
  status: OpportunityStatusValue;
}

export interface OpportunityDetailDto extends OpportunityListItemDto {
  convertedQuotationPublicId: string | null;
  currencyPublicId: string | null;
  notes: string | null;
  lostReason: string | null;
  createdAt: string | null;
  updatedAt: string | null;
  rowVersion: string | null;
}

export interface OpportunitiesListQuery {
  pageNumber: number;
  pageSize: number;
  status?: OpportunityStatusValue | null;
  partnerPublicId?: string | null;
  ownerSalesRepresentativePublicId?: string | null;
  pipelineStagePublicId?: string | null;
}

export interface OpportunityCreatePayload {
  title: string;
  partnerPublicId: string;
  ownerSalesRepresentativePublicId?: string | null;
  pipelineStagePublicId: string;
  expectedCloseDate?: string | null;
  estimatedValue: number;
  probability?: number | null;
  currencyPublicId?: string | null;
  notes?: string | null;
}

export interface OpportunityUpdatePayload extends OpportunityCreatePayload {
  rowVersion?: string | null;
}

export interface ChangePipelineStagePayload {
  pipelineStagePublicId: string;
  probability?: number | null;
}

export interface PipelineStageListItemDto {
  publicId: string;
  nameAr: string;
  nameEn: string;
  order: number;
  probabilityDefault: number;
  systemDefault: boolean;
  color: string | null;
  isWonStage: boolean;
  isLostStage: boolean;
  allowQuotationGeneration: boolean;
  active: boolean;
}

export interface PipelineBoardStageDto {
  pipelineStagePublicId: string;
  nameEn: string;
  nameAr: string;
  order: number;
  color: string | null;
  probabilityDefault: number;
  opportunities: OpportunityListItemDto[];
}

export interface PipelineBoardDto {
  stages: PipelineBoardStageDto[];
}

export interface CrmOpportunityStageHistoryItemDto {
  publicId: string;
  pipelineStagePublicId: string;
  pipelineStageNameAr: string;
  pipelineStageNameEn: string;
  enteredAt: string;
  exitedAt: string | null;
}

export interface OpportunityTimelineDto {
  stageHistory: CrmOpportunityStageHistoryItemDto[];
  activities: CrmTimelineActivityItemDto[];
  auditEvents: CrmTimelineAuditItemDto[];
}
