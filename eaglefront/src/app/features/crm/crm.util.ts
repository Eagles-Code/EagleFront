import type { I18nService } from '../../core/i18n/i18n.service';
import type { LocaleId } from '../../core/i18n/locale.util';
import { HttpErrorResponse } from '@angular/common/http';
import { ApiBusinessError } from '../../core/errors/api-business.error';
import { CrmActivityType } from '../../core/crm/crm-activity.model';
import { LeadSourceType, LeadStatus, type LeadListItemDto } from '../../core/crm/crm-lead.model';
import { OpportunityStatus } from '../../core/crm/crm-opportunity.model';
import { CrmActivityPriority } from '../../core/crm/crm-lead.model';

export function crmDisplayName(row: { nameAr: string; nameEn: string }, lang: LocaleId): string {
  if (lang === 'ar') {
    return row.nameAr?.trim() || row.nameEn?.trim() || '—';
  }
  return row.nameEn?.trim() || row.nameAr?.trim() || '—';
}

export function crmInitial(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) {
    return '?';
  }
  if (parts.length === 1) {
    return parts[0]!.slice(0, 2).toUpperCase();
  }
  return (parts[0]![0] ?? '') + (parts[1]![0] ?? '');
}

export function leadStatusLabel(status: number, i18n: I18nService): string {
  const key = (
    {
      [LeadStatus.New]: 'crm.leadStatus.new',
      [LeadStatus.Contacted]: 'crm.leadStatus.contacted',
      [LeadStatus.Qualified]: 'crm.leadStatus.qualified',
      [LeadStatus.Converted]: 'crm.leadStatus.converted',
      [LeadStatus.Lost]: 'crm.leadStatus.lost',
    } as Record<number, string>
  )[status];
  return key ? i18n.translate(key) : String(status);
}

export function leadSourceLabel(source: number, i18n: I18nService): string {
  const key = (
    {
      [LeadSourceType.Website]: 'crm.leadSource.website',
      [LeadSourceType.Referral]: 'crm.leadSource.referral',
      [LeadSourceType.ColdCall]: 'crm.leadSource.coldCall',
      [LeadSourceType.SocialMedia]: 'crm.leadSource.socialMedia',
      [LeadSourceType.Exhibition]: 'crm.leadSource.exhibition',
      [LeadSourceType.EmailCampaign]: 'crm.leadSource.emailCampaign',
      [LeadSourceType.Advertisement]: 'crm.leadSource.advertisement',
      [LeadSourceType.Other]: 'crm.leadSource.other',
    } as Record<number, string>
  )[source];
  return key ? i18n.translate(key) : String(source);
}

export function opportunityStatusLabel(status: number, i18n: I18nService): string {
  const key = (
    {
      [OpportunityStatus.Open]: 'crm.opportunityStatus.open',
      [OpportunityStatus.Won]: 'crm.opportunityStatus.won',
      [OpportunityStatus.Lost]: 'crm.opportunityStatus.lost',
    } as Record<number, string>
  )[status];
  return key ? i18n.translate(key) : String(status);
}

export function activityTypeLabel(type: number, i18n: I18nService): string {
  const key = (
    {
      [CrmActivityType.Call]: 'crm.activityType.call',
      [CrmActivityType.Meeting]: 'crm.activityType.meeting',
      [CrmActivityType.Email]: 'crm.activityType.email',
      [CrmActivityType.Visit]: 'crm.activityType.visit',
      [CrmActivityType.Task]: 'crm.activityType.task',
      [CrmActivityType.Reminder]: 'crm.activityType.reminder',
    } as Record<number, string>
  )[type];
  return key ? i18n.translate(key) : String(type);
}

export function activityPriorityLabel(priority: number, i18n: I18nService): string {
  const key = (
    {
      [CrmActivityPriority.Low]: 'crm.activityPriority.low',
      [CrmActivityPriority.Medium]: 'crm.activityPriority.medium',
      [CrmActivityPriority.High]: 'crm.activityPriority.high',
    } as Record<number, string>
  )[priority];
  return key ? i18n.translate(key) : String(priority);
}

export function leadStatusDotClass(status: number): string {
  switch (status) {
    case LeadStatus.New:
      return 'crm-status-dot crm-status-dot--new';
    case LeadStatus.Contacted:
      return 'crm-status-dot crm-status-dot--contacted';
    case LeadStatus.Qualified:
      return 'crm-status-dot crm-status-dot--qualified';
    case LeadStatus.Converted:
      return 'crm-status-dot crm-status-dot--converted';
    case LeadStatus.Lost:
      return 'crm-status-dot crm-status-dot--lost';
    default:
      return 'crm-status-dot';
  }
}

export function computeLeadInterestScore(status: number, priority: number | null): number {
  let score = 40;
  switch (status) {
    case LeadStatus.New:
      score = 45;
      break;
    case LeadStatus.Contacted:
      score = 62;
      break;
    case LeadStatus.Qualified:
      score = 85;
      break;
    case LeadStatus.Converted:
      score = 100;
      break;
    case LeadStatus.Lost:
      score = 15;
      break;
  }
  if (priority === CrmActivityPriority.High) {
    score = Math.min(100, score + 8);
  } else if (priority === CrmActivityPriority.Low) {
    score = Math.max(0, score - 8);
  }
  return score;
}

export function upcomingActivityCardClass(type: number): string {
  switch (type) {
    case CrmActivityType.Call:
      return 'crm-upcoming-card crm-upcoming-card--call';
    case CrmActivityType.Meeting:
      return 'crm-upcoming-card crm-upcoming-card--meeting';
    case CrmActivityType.Email:
      return 'crm-upcoming-card crm-upcoming-card--email';
    case CrmActivityType.Task:
      return 'crm-upcoming-card crm-upcoming-card--task';
    default:
      return 'crm-upcoming-card';
  }
}

export function leadStatusBadgeClass(status: number): string {
  switch (status) {
    case LeadStatus.New:
      return 'crm-badge crm-badge--lead-new';
    case LeadStatus.Contacted:
      return 'crm-badge crm-badge--lead-contacted';
    case LeadStatus.Qualified:
      return 'crm-badge crm-badge--lead-qualified';
    case LeadStatus.Converted:
      return 'crm-badge crm-badge--lead-converted';
    case LeadStatus.Lost:
      return 'crm-badge crm-badge--lead-lost';
    default:
      return 'crm-badge crm-badge--unknown';
  }
}

export function leadSourceBadgeClass(source: number): string {
  switch (source) {
    case LeadSourceType.Website:
      return 'crm-badge crm-badge--source-website';
    case LeadSourceType.Referral:
      return 'crm-badge crm-badge--source-referral';
    case LeadSourceType.SocialMedia:
      return 'crm-badge crm-badge--source-social';
    case LeadSourceType.ColdCall:
      return 'crm-badge crm-badge--source-cold';
    default:
      return 'crm-badge crm-badge--source-other';
  }
}

export function activityTypeBadgeClass(type: number): string {
  switch (type) {
    case CrmActivityType.Call:
      return 'crm-badge crm-badge--activity-call';
    case CrmActivityType.Meeting:
      return 'crm-badge crm-badge--activity-meeting';
    case CrmActivityType.Email:
      return 'crm-badge crm-badge--activity-email';
    case CrmActivityType.Task:
      return 'crm-badge crm-badge--activity-task';
    default:
      return 'crm-badge crm-badge--activity-other';
  }
}

export function formatCrmDate(value: string | null | undefined, lang: LocaleId): string {
  if (!value) {
    return '—';
  }
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) {
    return value;
  }
  return d.toLocaleDateString(lang === 'ar' ? 'ar-SA' : 'en-GB', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

export function formatCrmMoney(value: number | null | undefined, lang: LocaleId): string {
  if (value === null || value === undefined) {
    return '—';
  }
  return value.toLocaleString(lang === 'ar' ? 'ar-SA' : 'en-GB', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export function leadCanConvert(row: LeadListItemDto): boolean {
  return row.status !== LeadStatus.Converted && row.status !== LeadStatus.Lost;
}

export function leadCanQualify(row: Pick<LeadListItemDto, 'status'>): boolean {
  return row.status === LeadStatus.New || row.status === LeadStatus.Contacted;
}

export function crmAppPath(suffix = ''): string {
  const base = '/app/crm';
  if (!suffix) {
    return base;
  }
  const path = suffix.startsWith('/') ? suffix.slice(1) : suffix;
  return `${base}/${path}`;
}

export function resolveCrmError(
  err: unknown,
  i18n: I18nService,
  options?: { forbiddenKey?: string },
): string {
  if (err instanceof ApiBusinessError) {
    if (err.code) {
      const suffix = err.code.replace(/^Crm\./, '');
      const key = `crm.errors.${suffix.charAt(0).toLowerCase()}${suffix.slice(1)}`;
      const translated = i18n.translate(key);
      if (translated !== key) {
        return translated;
      }
    }
    if (err.message && !err.message.startsWith('Crm.') && !err.message.startsWith('General.')) {
      return err.message;
    }
    return i18n.translate('crm.errors.generic');
  }
  if (err instanceof HttpErrorResponse && err.status === 403) {
    return i18n.translate(options?.forbiddenKey ?? 'crm.leads.errorForbidden');
  }
  return i18n.translate('crm.errors.generic');
}
