import type { AuditActionType, AuditLogRowDto } from './audit-log.model';

const ACTION_VERBS_AR: Record<AuditActionType, string> = {
  Create: 'بإنشاء',
  Update: 'بتعديل',
  Delete: 'بحذف',
  Post: 'بترحيل',
  Cancel: 'بإلغاء',
  Approve: 'باعتماد',
  Reject: 'برفض',
  Login: 'بتسجيل دخول',
  Logout: 'بتسجيل خروج',
  Print: 'بطباعة',
  Notify: 'بإرسال إشعار لـ',
  SendEmail: 'بإرسال بريد لـ',
  Submit: 'بإرسال',
  Receive: 'باستلام',
  Resolve: 'بحل',
};

const ACTION_VERBS_EN: Record<AuditActionType, string> = {
  Create: 'created',
  Update: 'updated',
  Delete: 'deleted',
  Post: 'posted',
  Cancel: 'cancelled',
  Approve: 'approved',
  Reject: 'rejected',
  Login: 'logged in to',
  Logout: 'logged out of',
  Print: 'printed',
  Notify: 'sent a notification for',
  SendEmail: 'sent an email for',
  Submit: 'submitted',
  Receive: 'received',
  Resolve: 'resolved',
};

function humanizeEntityName(entityName: string): string {
  return entityName.replace(/([a-z])([A-Z])/g, '$1 $2');
}

function resolveEntityLabel(row: AuditLogRowDto, lang: 'ar' | 'en'): string {
  const localized = lang === 'ar' ? row.entityNameAr?.trim() : row.entityNameEn?.trim();
  if (localized) {
    return localized;
  }

  const fallback = lang === 'ar' ? row.entityNameEn?.trim() : row.entityNameAr?.trim();
  if (fallback) {
    return fallback;
  }

  return humanizeEntityName(row.entityName);
}

export function buildAuditLogFallbackMessage(row: AuditLogRowDto, lang: 'ar' | 'en'): string {
  const user =
    lang === 'ar'
      ? row.userDisplayNameAr?.trim() || row.userDisplayName?.trim() || 'مستخدم غير معروف'
      : row.userDisplayName?.trim() || row.userDisplayNameAr?.trim() || 'Unknown user';

  const entityType = resolveEntityLabel(row, lang);
  const verb = lang === 'ar' ? ACTION_VERBS_AR[row.actionType] : ACTION_VERBS_EN[row.actionType];
  const hasValidEntityId =
    row.entityId !== null &&
    row.entityId > 0 &&
    row.entityId < Number.MAX_SAFE_INTEGER;
  const ref =
    hasValidEntityId
      ? lang === 'ar'
        ? `رقم ${row.entityId}`
        : `#${row.entityId}`
      : '';

  if (lang === 'ar') {
    return ref
      ? `قام المستخدم ${user} ${verb} ${entityType} ${ref}.`
      : `قام المستخدم ${user} ${verb} ${entityType}.`;
  }

  return ref ? `${user} ${verb} ${entityType} ${ref}.` : `${user} ${verb} ${entityType}.`;
}
