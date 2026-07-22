import type { PagedResult } from '../models/api-response.model';
import type { UserNotificationDto } from './notifications.service';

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

function num(o: Record<string, unknown>, camel: string, pascal: string): number | null {
  const v = o[camel] ?? o[pascal];
  if (v === null || v === undefined || v === '') {
    return null;
  }
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) ? n : null;
}

function bool(o: Record<string, unknown>, camel: string, pascal: string): boolean {
  const v = o[camel] ?? o[pascal];
  return v === true || v === 'true';
}

function guidNull(o: Record<string, unknown>, camel: string, pascal: string): string | null {
  const v = o[camel] ?? o[pascal];
  if (v === null || v === undefined || v === '') {
    return null;
  }
  if (typeof v === 'object') {
    const inner = (v as Record<string, unknown>)['value'] ?? (v as Record<string, unknown>)['Value'];
    if (inner != null && inner !== '') {
      return String(inner).trim() || null;
    }
  }
  return String(v).trim() || null;
}

export function normalizeUserNotification(raw: unknown): UserNotificationDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    publicId: str(o, 'publicId', 'PublicId'),
    type: num(o, 'type', 'Type') ?? 0,
    priority: num(o, 'priority', 'Priority') ?? 0,
    titleAr: str(o, 'titleAr', 'TitleAr'),
    titleEn: str(o, 'titleEn', 'TitleEn'),
    messageAr: strNull(o, 'messageAr', 'MessageAr'),
    messageEn: strNull(o, 'messageEn', 'MessageEn'),
    referenceEntityType: num(o, 'referenceEntityType', 'ReferenceEntityType'),
    referenceEntityId: num(o, 'referenceEntityId', 'ReferenceEntityId'),
    referenceEntityPublicId:
      guidNull(o, 'referenceEntityPublicId', 'ReferenceEntityPublicId') ??
      guidNull(o, 'entityPublicId', 'EntityPublicId') ??
      guidNull(o, 'referencePublicId', 'ReferencePublicId'),
    performedByUserId: num(o, 'performedByUserId', 'PerformedByUserId'),
    performedByUserName: strNull(o, 'performedByUserName', 'PerformedByUserName'),
    performedByUserNameAr: strNull(o, 'performedByUserNameAr', 'PerformedByUserNameAr'),
    performedByUserNameEn: strNull(o, 'performedByUserNameEn', 'PerformedByUserNameEn'),
    isRead: bool(o, 'isRead', 'IsRead'),
    readAt: strNull(o, 'readAt', 'ReadAt'),
    createdAt: str(o, 'createdAt', 'CreatedAt'),
  };
}

export function normalizePagedNotificationResult(raw: unknown): PagedResult<UserNotificationDto> {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const itemsRaw = (o['items'] ?? o['Items']) as unknown;
  const items = Array.isArray(itemsRaw) ? itemsRaw.map(normalizeUserNotification) : [];
  const pageNumber = num(o, 'pageNumber', 'PageNumber') ?? 1;
  const pageSize = num(o, 'pageSize', 'PageSize') ?? 10;
  const totalCount = num(o, 'totalCount', 'TotalCount') ?? 0;
  const totalPages = num(o, 'totalPages', 'TotalPages') ?? 0;
  return { items, pageNumber, pageSize, totalCount, totalPages };
}
