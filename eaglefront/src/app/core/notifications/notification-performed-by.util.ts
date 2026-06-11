import { localizedPersonName } from '../identity/user-display';
import type { LocaleId } from '../i18n/locale.util';

export interface NotificationPerformerNames {
  performedByUserId?: number | null;
  performedByUserName?: string | null;
  performedByUserNameAr?: string | null;
  performedByUserNameEn?: string | null;
}

const SYSTEM_ACTOR_NAMES = new Set(['system', 'system administrator', 'النظام', 'مدير النظام']);

function isSystemNotificationActor(n: NotificationPerformerNames): boolean {
  if (n.performedByUserId != null && n.performedByUserId > 0) {
    return false;
  }

  const legacy = n.performedByUserName?.trim().toLowerCase() ?? '';
  return !legacy || SYSTEM_ACTOR_NAMES.has(legacy);
}

export function notificationPerformedByLabel(
  lang: LocaleId,
  n: NotificationPerformerNames,
  systemActorLabel: string,
): string {
  if (isSystemNotificationActor(n)) {
    return systemActorLabel;
  }

  return localizedPersonName(lang, {
    ar: n.performedByUserNameAr,
    en: n.performedByUserNameEn,
    fallback: n.performedByUserName,
  });
}
