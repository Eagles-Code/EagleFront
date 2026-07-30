import type { PagedResult } from '../models/api-response.model';
import { normalizeGuidString } from '../organizations/organization-dto-normalize';
import {
  AUDIT_ACTION_TYPE_BY_VALUE,
  AUDIT_ACTION_TYPES,
  type AuditActionType,
  type AuditLogRowDto,
} from './audit-log.model';

function str(o: Record<string, unknown>, camel: string, pascal: string): string {
  const v = o[camel] ?? o[pascal];
  if (v === null || v === undefined) {
    return '';
  }
  return String(v);
}

function strNull(o: Record<string, unknown>, camel: string, pascal: string): string | null {
  const v = o[camel] ?? o[pascal];
  if (v === null || v === undefined || v === '') {
    return null;
  }
  return String(v);
}

function numNull(o: Record<string, unknown>, camel: string, pascal: string): number | null {
  const v = o[camel] ?? o[pascal];
  if (v === null || v === undefined || v === '') {
    return null;
  }
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) ? n : null;
}

function normalizeActionType(raw: unknown): AuditActionType {
  if (typeof raw === 'number' && AUDIT_ACTION_TYPE_BY_VALUE[raw]) {
    return AUDIT_ACTION_TYPE_BY_VALUE[raw];
  }
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if ((AUDIT_ACTION_TYPES as readonly string[]).includes(trimmed)) {
      return trimmed as AuditActionType;
    }
    const asNum = Number(trimmed);
    if (Number.isFinite(asNum) && AUDIT_ACTION_TYPE_BY_VALUE[asNum]) {
      return AUDIT_ACTION_TYPE_BY_VALUE[asNum];
    }
  }
  return 'Update';
}

export function normalizeAuditLogRow(raw: unknown): AuditLogRowDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const branchPublicId = strNull(o, 'branchPublicId', 'BranchPublicId');
  const userPublicId = strNull(o, 'userPublicId', 'UserPublicId');
  return {
    publicId: normalizeGuidString(str(o, 'publicId', 'PublicId')) || str(o, 'publicId', 'PublicId'),
    occurredAt: str(o, 'occurredAt', 'OccurredAt'),
    branchPublicId: branchPublicId ? normalizeGuidString(branchPublicId) || branchPublicId : null,
    branchNameEn: strNull(o, 'branchNameEn', 'BranchNameEn'),
    branchNameAr: strNull(o, 'branchNameAr', 'BranchNameAr'),
    userPublicId: userPublicId ? normalizeGuidString(userPublicId) || userPublicId : null,
    userDisplayName: strNull(o, 'userDisplayName', 'UserDisplayName'),
    userDisplayNameAr: strNull(o, 'userDisplayNameAr', 'UserDisplayNameAr'),
    actionType: normalizeActionType(o['actionType'] ?? o['ActionType']),
    entityName: str(o, 'entityName', 'EntityName'),
    entityNameAr: str(o, 'entityNameAr', 'EntityNameAr'),
    entityNameEn: str(o, 'entityNameEn', 'EntityNameEn'),
    entityId: numNull(o, 'entityId', 'EntityId'),
    moduleKey: str(o, 'moduleKey', 'ModuleKey') || 'core',
    messageAr: str(o, 'messageAr', 'MessageAr'),
    messageEn: str(o, 'messageEn', 'MessageEn'),
  };
}

export function normalizePagedAuditLogResult(raw: unknown): PagedResult<AuditLogRowDto> {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const itemsRaw = o['items'] ?? o['Items'];
  const items = Array.isArray(itemsRaw) ? itemsRaw.map(normalizeAuditLogRow) : [];
  const pageNumber = Number(o['pageNumber'] ?? o['PageNumber'] ?? 1);
  const pageSize = Number(o['pageSize'] ?? o['PageSize'] ?? 10);
  const totalCount = Number(o['totalCount'] ?? o['TotalCount'] ?? 0);
  const totalPagesRaw = o['totalPages'] ?? o['TotalPages'];
  const totalPages =
    totalPagesRaw !== undefined && totalPagesRaw !== null
      ? Number(totalPagesRaw)
      : pageSize > 0
        ? Math.ceil(totalCount / pageSize)
        : 0;
  return {
    items,
    pageNumber: Number.isFinite(pageNumber) ? pageNumber : 1,
    pageSize: Number.isFinite(pageSize) ? pageSize : 10,
    totalCount: Number.isFinite(totalCount) ? totalCount : 0,
    totalPages: Number.isFinite(totalPages) ? totalPages : 0,
  };
}
