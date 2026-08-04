import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
import { userDisplayName, userInitials } from '../../core/identity/user-display';
import { I18nService } from '../../core/i18n/i18n.service';
import { TranslatePipe } from '../../core/i18n/translate.pipe';
import { ThemeGalleryComponent } from '../../core/theme/theme-gallery.component';
import type { CurrentUser, RoleSummary } from '../../core/models/identity.model';

const WEEK_KEYS = new Set([
  'sunday',
  'monday',
  'tuesday',
  'wednesday',
  'thursday',
  'friday',
  'saturday',
]);

/** Aligns with typical .NET `DayOfWeek` / JS `Date#getDay()` (0 = Sunday … 6 = Saturday). */
const WEEK_INDEX_TO_KEY = [
  'sunday',
  'monday',
  'tuesday',
  'wednesday',
  'thursday',
  'friday',
  'saturday',
] as const;

@Component({
  selector: 'app-profile-page',
  imports: [TranslatePipe, DecimalPipe, RouterLink, ThemeGalleryComponent],
  templateUrl: './profile-page.component.html',
  styleUrl: './profile-page.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProfilePageComponent {
  private readonly i18n = inject(I18nService);
  protected readonly user = inject(AuthService).user;

  /** Placeholder metrics for layout preview until APIs exist */
  protected readonly statDemos = {
    tasks: 128,
    approvals: 42,
    hours: 1240,
    notifications: 12,
  } as const;

  protected displayName(u: CurrentUser): string {
    return userDisplayName(u, this.i18n.lang());
  }

  protected initials(u: CurrentUser): string {
    return userInitials(u, this.i18n.lang());
  }

  protected roleLabel(r: RoleSummary): string {
    return this.i18n.lang() === 'en' ? r.nameEn : r.nameAr;
  }

  protected secondaryRoleLabel(r: RoleSummary): string {
    return this.i18n.lang() === 'en' ? r.nameAr : r.nameEn;
  }

  protected regionLabel(code: string | undefined | null): string {
    if (!code?.trim()) {
      return '—';
    }
    const c = code.trim().toUpperCase();
    const loc = this.i18n.lang() === 'en' ? 'en' : 'ar';
    try {
      return new Intl.DisplayNames([loc], { type: 'region' }).of(c) ?? c;
    } catch {
      return c;
    }
  }

  protected currencyLabel(code: string | undefined | null): string {
    if (!code?.trim()) {
      return '—';
    }
    const c = code.trim().toUpperCase();
    const loc = this.i18n.lang() === 'en' ? 'en' : 'ar';
    try {
      const dn = new Intl.DisplayNames([loc], { type: 'currency' });
      const name = dn.of(c);
      return name ? `${name} (${c})` : c;
    } catch {
      return c;
    }
  }

  protected languageLabel(code: string | undefined | null): string {
    if (!code?.trim()) {
      return '—';
    }
    const c = code.trim().toLowerCase();
    const loc = this.i18n.lang() === 'en' ? 'en' : 'ar';
    try {
      return new Intl.DisplayNames([loc], { type: 'language' }).of(c) ?? c;
    } catch {
      return c;
    }
  }

  protected weekStartLabel(raw: string | number | undefined | null): string {
    if (raw === undefined || raw === null) {
      return '—';
    }
    if (typeof raw === 'number' && Number.isFinite(raw)) {
      const n = Math.trunc(raw);
      if (n === 7) {
        return this.i18n.translate('shell.profile.weekDay.sunday');
      }
      if (n >= 0 && n <= 6) {
        const key = WEEK_INDEX_TO_KEY[n];
        return this.i18n.translate(`shell.profile.weekDay.${key}`);
      }
      return String(raw);
    }
    const s = String(raw).trim();
    if (!s) {
      return '—';
    }
    const key = s.toLowerCase();
    if (WEEK_KEYS.has(key)) {
      return this.i18n.translate(`shell.profile.weekDay.${key}`);
    }
    if (/^[0-6]$/.test(s)) {
      const k = WEEK_INDEX_TO_KEY[Number(s)];
      return this.i18n.translate(`shell.profile.weekDay.${k}`);
    }
    if (s === '7') {
      return this.i18n.translate('shell.profile.weekDay.sunday');
    }
    return s;
  }

  protected securityScorePercent(u: CurrentUser): number {
    let n = 0;
    if (u.email?.trim()) {
      n++;
    }
    if (u.phone?.trim()) {
      n++;
    }
    if (!u.isLocked) {
      n++;
    }
    return Math.round((n / 3) * 100);
  }
}
