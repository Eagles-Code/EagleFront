import type { LocaleId } from '../i18n/locale.util';
import type { CurrentUser } from '../models/identity.model';

export function userDisplayName(u: CurrentUser, lang: LocaleId): string {
  return lang === 'en' ? u.fullNameEn : u.fullNameAr;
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
