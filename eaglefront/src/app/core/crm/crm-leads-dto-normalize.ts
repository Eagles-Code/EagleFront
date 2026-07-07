import type { PagedResult } from '../models/api-response.model';
import { extractCreatedPublicId } from '../partners/partner-dto-normalize';
import type {
  CrmTimelineActivityItemDto,
  CrmTimelineAuditItemDto,
  LeadDetailDto,
  LeadListItemDto,
  LeadTimelineDto,
} from './crm-lead.model';
import {
  crmAsRecord,
  crmBool,
  crmDateOrNull,
  crmEnumNum,
  crmEnumNumOrNull,
  crmNum,
  crmNumOrNull,
  crmRowVersion,
  crmStr,
  crmStrNull,
  normalizePagedCrmResult,
} from './crm-dto-shared';
import {
  CRM_ACTIVITY_PRIORITY_MAP,
  CRM_ACTIVITY_TYPE_MAP,
  CRM_LEAD_SOURCE_MAP,
  CRM_LEAD_STATUS_MAP,
} from './crm-enum-maps';
import { LeadSourceType, LeadStatus } from './crm-lead.model';

export { extractCreatedPublicId };

function normalizeLeadListItem(raw: unknown): LeadListItemDto {
  const o = crmAsRecord(raw);
  return {
    publicId: crmStrNull(o, 'publicId', 'PublicId') ?? '',
    code: crmStr(o, 'code', 'Code'),
    nameAr: crmStr(o, 'nameAr', 'NameAr'),
    nameEn: crmStr(o, 'nameEn', 'NameEn'),
    phone: crmStrNull(o, 'phone', 'Phone'),
    email: crmStrNull(o, 'email', 'Email'),
    sourceType: crmEnumNum(o, 'sourceType', 'SourceType', CRM_LEAD_SOURCE_MAP, LeadSourceType.Website) as LeadListItemDto['sourceType'],
    status: crmEnumNum(o, 'status', 'Status', CRM_LEAD_STATUS_MAP, LeadStatus.New) as LeadListItemDto['status'],
    ownerSalesRepresentativePublicId: crmStrNull(o, 'ownerSalesRepresentativePublicId', 'OwnerSalesRepresentativePublicId'),
    expectedValue: crmNumOrNull(o, 'expectedValue', 'ExpectedValue'),
    priority: crmEnumNumOrNull(o, 'priority', 'Priority', CRM_ACTIVITY_PRIORITY_MAP) as LeadListItemDto['priority'],
    nextFollowUpDate: crmDateOrNull(o, 'nextFollowUpDate', 'NextFollowUpDate'),
    createdAt: crmDateOrNull(o, 'createdAt', 'CreatedAt'),
  };
}

export function normalizeLeadDetail(raw: unknown): LeadDetailDto {
  const base = normalizeLeadListItem(raw);
  const o = crmAsRecord(raw);
  return {
    ...base,
    ownerSalesRepresentativeNameEn: crmStrNull(o, 'ownerSalesRepresentativeNameEn', 'OwnerSalesRepresentativeNameEn'),
    lostReason: crmStrNull(o, 'lostReason', 'LostReason'),
    convertedPartnerPublicId: crmStrNull(o, 'convertedPartnerPublicId', 'ConvertedPartnerPublicId'),
    notes: crmStrNull(o, 'notes', 'Notes'),
    tags: crmStrNull(o, 'tags', 'Tags'),
    firstContactDate: crmDateOrNull(o, 'firstContactDate', 'FirstContactDate'),
    lastContactDate: crmDateOrNull(o, 'lastContactDate', 'LastContactDate'),
    updatedAt: crmDateOrNull(o, 'updatedAt', 'UpdatedAt'),
    rowVersion: crmRowVersion(o),
  };
}

export function normalizePagedLeadResult(raw: unknown): PagedResult<LeadListItemDto> {
  return normalizePagedCrmResult(raw, normalizeLeadListItem);
}

export function normalizeTimelineActivity(raw: unknown): CrmTimelineActivityItemDto {
  const o = crmAsRecord(raw);
  return {
    publicId: crmStrNull(o, 'publicId', 'PublicId') ?? '',
    activityType: crmEnumNum(o, 'activityType', 'ActivityType', CRM_ACTIVITY_TYPE_MAP, 1) as CrmTimelineActivityItemDto['activityType'],
    subject: crmStr(o, 'subject', 'Subject'),
    dueDate: crmDateOrNull(o, 'dueDate', 'DueDate'),
    completedDate: crmDateOrNull(o, 'completedDate', 'CompletedDate'),
    isCompleted: crmBool(o, 'isCompleted', 'IsCompleted'),
    priority: crmEnumNum(o, 'priority', 'Priority', CRM_ACTIVITY_PRIORITY_MAP, 2) as CrmTimelineActivityItemDto['priority'],
    outcome: crmStrNull(o, 'outcome', 'Outcome'),
    createdAt: crmDateOrNull(o, 'createdAt', 'CreatedAt'),
  };
}

export function normalizeTimelineAudit(raw: unknown): CrmTimelineAuditItemDto {
  const o = crmAsRecord(raw);
  return {
    publicId: crmStrNull(o, 'publicId', 'PublicId') ?? '',
    actionCode: crmStr(o, 'actionCode', 'ActionCode'),
    oldValuesJson: crmStrNull(o, 'oldValuesJson', 'OldValuesJson'),
    newValuesJson: crmStrNull(o, 'newValuesJson', 'NewValuesJson'),
    createdAt: crmDateOrNull(o, 'createdAt', 'CreatedAt'),
    userName: crmStrNull(o, 'userName', 'UserName'),
  };
}

export function normalizeLeadTimeline(raw: unknown): LeadTimelineDto {
  const o = crmAsRecord(raw);
  const activitiesRaw = o['activities'] ?? o['Activities'];
  const auditRaw = o['auditEvents'] ?? o['AuditEvents'];
  return {
    activities: Array.isArray(activitiesRaw) ? activitiesRaw.map(normalizeTimelineActivity) : [],
    auditEvents: Array.isArray(auditRaw) ? auditRaw.map(normalizeTimelineAudit) : [],
  };
}
