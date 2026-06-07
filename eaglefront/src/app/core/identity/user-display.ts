import type { LocaleId } from '../i18n/locale.util';
import type { CurrentUser } from '../models/identity.model';
import type { UserListItemDto } from '../models/users.model';

export function localizedPersonName(
  lang: LocaleId,
  names: { ar?: string | null; en?: string | null; fallback?: string | null },
): string {
  const ar = names.ar?.trim() ?? '';
  const en = names.en?.trim() ?? '';
  const fallback = names.fallback?.trim() ?? '';
  if (lang === 'en') {
    return en || ar || fallback;
  }
  return ar || en || fallback;
}

export function userDisplayName(u: CurrentUser, lang: LocaleId): string {
  return localizedPersonName(lang, {
    ar: u.fullNameAr,
    en: u.fullNameEn,
    fallback: u.userName,
  });
}

export function userListItemDisplayName(u: UserListItemDto, lang: LocaleId): string {
  return localizedPersonName(lang, {
    ar: u.fullNameAr,
    en: u.fullNameEn,
    fallback: u.userName,
  });
}

export function userInitials(u: CurrentUser, lang: LocaleId): string {
  const name = userDisplayName(u, lang).trim();
  if (!name) {
    return '?';
  }
  const parts = name.split(/\s+/).filter(Boolean);
  if (parts.length === 1) {
    return parts[0]!.slice(0, 2).toUpperCase();
  }
  return (parts[0]![0]! + parts[parts.length - 1]![0]!).toUpperCase();
}
