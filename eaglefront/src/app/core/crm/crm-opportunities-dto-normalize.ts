import type { PagedResult } from '../models/api-response.model';
import { extractCreatedPublicId } from '../partners/partner-dto-normalize';
import type {
  CrmOpportunityStageHistoryItemDto,
  OpportunityDetailDto,
  OpportunityListItemDto,
  OpportunityTimelineDto,
  PipelineBoardDto,
  PipelineBoardStageDto,
  PipelineStageListItemDto,
} from './crm-opportunity.model';
import {
  crmAsRecord,
  crmBool,
  crmDateOrNull,
  crmEnumNum,
  crmNum,
  crmNumOrNull,
  crmRowVersion,
  crmStr,
  crmStrNull,
  normalizePagedCrmResult,
} from './crm-dto-shared';
import { CRM_OPPORTUNITY_STATUS_MAP } from './crm-enum-maps';
import { OpportunityStatus } from './crm-opportunity.model';
import { normalizeTimelineActivity, normalizeTimelineAudit } from './crm-leads-dto-normalize';

export { extractCreatedPublicId };

function normalizeOpportunityListItem(raw: unknown): OpportunityListItemDto {
  const o = crmAsRecord(raw);
  return {
    publicId: crmStrNull(o, 'publicId', 'PublicId') ?? '',
    code: crmStr(o, 'code', 'Code'),
    title: crmStr(o, 'title', 'Title'),
    partnerPublicId: crmStrNull(o, 'partnerPublicId', 'PartnerPublicId') ?? '',
    partnerNameAr: crmStr(o, 'partnerNameAr', 'PartnerNameAr'),
    partnerNameEn: crmStr(o, 'partnerNameEn', 'PartnerNameEn'),
    ownerSalesRepresentativePublicId: crmStrNull(o, 'ownerSalesRepresentativePublicId', 'OwnerSalesRepresentativePublicId'),
    ownerSalesRepresentativeNameAr: crmStrNull(o, 'ownerSalesRepresentativeNameAr', 'OwnerSalesRepresentativeNameAr'),
    ownerSalesRepresentativeNameEn: crmStrNull(o, 'ownerSalesRepresentativeNameEn', 'OwnerSalesRepresentativeNameEn'),
    pipelineStagePublicId: crmStrNull(o, 'pipelineStagePublicId', 'PipelineStagePublicId') ?? '',
    pipelineStageNameAr: crmStr(o, 'pipelineStageNameAr', 'PipelineStageNameAr'),
    pipelineStageNameEn: crmStr(o, 'pipelineStageNameEn', 'PipelineStageNameEn'),
    expectedCloseDate: crmDateOrNull(o, 'expectedCloseDate', 'ExpectedCloseDate'),
    estimatedValue: crmNum(o, 'estimatedValue', 'EstimatedValue', 0),
    probability: crmNum(o, 'probability', 'Probability', 0),
    status: crmEnumNum(o, 'status', 'Status', CRM_OPPORTUNITY_STATUS_MAP, OpportunityStatus.Open) as OpportunityListItemDto['status'],
  };
}

export function normalizeOpportunityDetail(raw: unknown): OpportunityDetailDto {
  const base = normalizeOpportunityListItem(raw);
  const o = crmAsRecord(raw);
  return {
    ...base,
    convertedQuotationPublicId: crmStrNull(o, 'convertedQuotationPublicId', 'ConvertedQuotationPublicId'),
    currencyPublicId: crmStrNull(o, 'currencyPublicId', 'CurrencyPublicId'),
    notes: crmStrNull(o, 'notes', 'Notes'),
    lostReason: crmStrNull(o, 'lostReason', 'LostReason'),
    createdAt: crmDateOrNull(o, 'createdAt', 'CreatedAt'),
    updatedAt: crmDateOrNull(o, 'updatedAt', 'UpdatedAt'),
    rowVersion: crmRowVersion(o),
  };
}

export function normalizePagedOpportunityResult(raw: unknown): PagedResult<OpportunityListItemDto> {
  return normalizePagedCrmResult(raw, normalizeOpportunityListItem);
}

export function normalizePipelineStage(raw: unknown): PipelineStageListItemDto {
  const o = crmAsRecord(raw);
  return {
    publicId: crmStrNull(o, 'publicId', 'PublicId') ?? '',
    nameAr: crmStr(o, 'nameAr', 'NameAr'),
    nameEn: crmStr(o, 'nameEn', 'NameEn'),
    order: crmNum(o, 'order', 'Order', 0),
    probabilityDefault: crmNum(o, 'probabilityDefault', 'ProbabilityDefault', 0),
    systemDefault: crmBool(o, 'systemDefault', 'SystemDefault'),
    color: crmStrNull(o, 'color', 'Color'),
    isWonStage: crmBool(o, 'isWonStage', 'IsWonStage'),
    isLostStage: crmBool(o, 'isLostStage', 'IsLostStage'),
    allowQuotationGeneration: crmBool(o, 'allowQuotationGeneration', 'AllowQuotationGeneration'),
    active: crmBool(o, 'active', 'Active', true),
  };
}

export function normalizePipelineStageList(raw: unknown): PipelineStageListItemDto[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  return raw.map(normalizePipelineStage);
}

function normalizeBoardStage(raw: unknown): PipelineBoardStageDto {
  const o = crmAsRecord(raw);
  const oppsRaw = o['opportunities'] ?? o['Opportunities'];
  return {
    pipelineStagePublicId: crmStrNull(o, 'pipelineStagePublicId', 'PipelineStagePublicId') ?? '',
    nameEn: crmStr(o, 'nameEn', 'NameEn'),
    nameAr: crmStr(o, 'nameAr', 'NameAr'),
    order: crmNum(o, 'order', 'Order', 0),
    color: crmStrNull(o, 'color', 'Color'),
    probabilityDefault: crmNum(o, 'probabilityDefault', 'ProbabilityDefault', 0),
    opportunities: Array.isArray(oppsRaw) ? oppsRaw.map(normalizeOpportunityListItem) : [],
  };
}

export function normalizePipelineBoard(raw: unknown): PipelineBoardDto {
  const o = crmAsRecord(raw);
  const stagesRaw = o['stages'] ?? o['Stages'];
  return {
    stages: Array.isArray(stagesRaw) ? stagesRaw.map(normalizeBoardStage) : [],
  };
}

function normalizeStageHistory(raw: unknown): CrmOpportunityStageHistoryItemDto {
  const o = crmAsRecord(raw);
  return {
    publicId: crmStrNull(o, 'publicId', 'PublicId') ?? '',
    pipelineStagePublicId: crmStrNull(o, 'pipelineStagePublicId', 'PipelineStagePublicId') ?? '',
    pipelineStageNameAr: crmStr(o, 'pipelineStageNameAr', 'PipelineStageNameAr'),
    pipelineStageNameEn: crmStr(o, 'pipelineStageNameEn', 'PipelineStageNameEn'),
    enteredAt: crmDateOrNull(o, 'enteredAt', 'EnteredAt') ?? '',
    exitedAt: crmDateOrNull(o, 'exitedAt', 'ExitedAt'),
  };
}

export function normalizeOpportunityTimeline(raw: unknown): OpportunityTimelineDto {
  const o = crmAsRecord(raw);
  const historyRaw = o['stageHistory'] ?? o['StageHistory'];
  const activitiesRaw = o['activities'] ?? o['Activities'];
  const auditRaw = o['auditEvents'] ?? o['AuditEvents'];
  return {
    stageHistory: Array.isArray(historyRaw) ? historyRaw.map(normalizeStageHistory) : [],
    activities: Array.isArray(activitiesRaw) ? activitiesRaw.map(normalizeTimelineActivity) : [],
    auditEvents: Array.isArray(auditRaw) ? auditRaw.map(normalizeTimelineAudit) : [],
  };
}
