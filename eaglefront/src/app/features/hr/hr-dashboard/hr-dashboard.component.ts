import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import {
  HrEssService,
  type HrEssAnnouncementDto,
  type HrEssDashboardDto,
  type HrEssRecentRequestDto,
} from '../../../core/hr/hr-ess.service';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import { HR_REQUEST_STATUS, type HrRequestStatus } from '../../../core/models/hr-request.model';
import type { LeaveRequestStatus } from '../../../core/models/leave-request.model';
import { hrRequestStatusBadgeClass } from '../hr-request.util';
import { leaveRequestStatusBadgeClass } from '../leave-request.util';
import { StyleVariantService } from '../../../core/theme/style-variant.service';
import { isModernDashboardStyle } from '../../../core/theme/appearance.util';
import { LumKpiCardComponent } from '../../../core/dashboard/luminous/lum-kpi-card.component';

@Component({
  selector: 'app-hr-dashboard',
  imports: [RouterLink, TranslatePipe, LumKpiCardComponent],
  templateUrl: './hr-dashboard.component.html',
  styleUrls: ['./hr-dashboard.component.scss', '../design/hr-design-shared.scss'],
  host: { class: 'hr-theme--enterprise' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HrDashboardComponent {
  protected readonly i18n = inject(I18nService);
  private readonly ess = inject(HrEssService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly styleVariant = inject(StyleVariantService);
  protected readonly dash = signal<HrEssDashboardDto | null>(null);
  protected readonly loadError = signal(false);
  protected readonly loading = signal(true);
  protected readonly isLuminous = computed(() => isModernDashboardStyle(this.styleVariant.variant()));

  protected readonly quickLinks = [
    { path: '/app/hr/leave-requests/new', queryParams: undefined, icon: 'flight_takeoff', key: 'ess.quickLeave' },
    { path: '/app/hr/requests/new', queryParams: { type: 1 }, icon: 'account_balance_wallet', key: 'ess.quickLoan' },
    { path: '/app/hr/requests/new', queryParams: { type: 2 }, icon: 'location_on', key: 'ess.quickMission' },
    { path: '/app/hr/requests/new', queryParams: { type: 7 }, icon: 'description', key: 'ess.quickCertificate' },
  ] as const;

  constructor() {
    this.ess.getDashboard().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (d) => {
        this.dash.set(d);
        this.loadError.set(false);
        this.loading.set(false);
      },
      error: () => {
        this.dash.set(null);
        this.loadError.set(true);
        this.loading.set(false);
      },
    });
  }

  protected employeeName(d: HrEssDashboardDto): string {
    if (this.i18n.lang() === 'ar') {
      return d.employeeNameAr ?? '';
    }
    return d.employeeNameEn ?? d.employeeNameAr ?? '';
  }

  protected greetingSubKey(d: HrEssDashboardDto): string {
    return d.todayUpdatesCount > 0 ? 'ess.greetingSubUpdates' : 'ess.greetingSubNoUpdates';
  }

  protected requestTypeLabel(row: HrEssRecentRequestDto): string {
    return this.i18n.lang() === 'ar' ? row.typeNameAr : row.typeNameEn || row.typeNameAr;
  }

  protected requestStatusClass(row: HrEssRecentRequestDto): string {
    if (row.source === 'leave') {
      return leaveRequestStatusBadgeClass(row.status as LeaveRequestStatus);
    }
    return hrRequestStatusBadgeClass(row.status as HrRequestStatus);
  }

  protected requestStatusLabel(row: HrEssRecentRequestDto): string {
    if (row.source === 'leave') {
      const ar: Record<number, string> = { 2: 'مقبول', 3: 'مرفوض', 4: 'ملغي' };
      const en: Record<number, string> = { 2: 'Approved', 3: 'Rejected', 4: 'Cancelled' };
      const map = this.i18n.lang() === 'en' ? en : ar;
      return map[row.status] ?? (this.i18n.lang() === 'en' ? 'Pending' : 'قيد المراجعة');
    }

    const ar: Record<number, string> = {
      [HR_REQUEST_STATUS.approved]: 'مقبول',
      [HR_REQUEST_STATUS.rejected]: 'مرفوض',
      [HR_REQUEST_STATUS.cancelled]: 'ملغي',
      [HR_REQUEST_STATUS.closed]: 'مغلق',
      [HR_REQUEST_STATUS.draft]: 'مسودة',
    };
    const en: Record<number, string> = {
      [HR_REQUEST_STATUS.approved]: 'Approved',
      [HR_REQUEST_STATUS.rejected]: 'Rejected',
      [HR_REQUEST_STATUS.cancelled]: 'Cancelled',
      [HR_REQUEST_STATUS.closed]: 'Closed',
      [HR_REQUEST_STATUS.draft]: 'Draft',
    };
    const map = this.i18n.lang() === 'en' ? en : ar;
    return map[row.status] ?? (this.i18n.lang() === 'en' ? 'Under review' : 'قيد المراجعة');
  }

  protected requestDetailLink(row: HrEssRecentRequestDto): string[] {
    return row.source === 'leave'
      ? ['/app/hr/leave-requests', row.publicId]
      : ['/app/hr/requests', row.publicId];
  }

  protected formatDate(value: string): string {
    if (!value) {
      return '—';
    }
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) {
      return value.slice(0, 10);
    }
    return new Intl.DateTimeFormat(this.i18n.lang() === 'en' ? 'en-GB' : 'ar-EG', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(date);
  }

  protected formatRelativeTime(value: string): string {
    if (!value) {
      return '';
    }
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) {
      return '';
    }
    const diffMs = Date.now() - date.getTime();
    const diffHours = Math.floor(diffMs / (1000 * 60 * 60));
    if (diffHours < 1) {
      return this.i18n.lang() === 'en' ? 'Just now' : 'الآن';
    }
    if (diffHours < 24) {
      return this.i18n.lang() === 'en' ? `${diffHours}h ago` : `منذ ${diffHours} ساعة`;
    }
    const diffDays = Math.floor(diffHours / 24);
    if (diffDays === 1) {
      return this.i18n.lang() === 'en' ? 'Yesterday' : 'أمس';
    }
    return this.i18n.lang() === 'en' ? `${diffDays} days` : `${diffDays} أيام`;
  }

  protected announcementTitle(a: HrEssAnnouncementDto): string {
    return this.i18n.lang() === 'ar' ? a.titleAr : a.titleEn || a.titleAr;
  }

  protected announcementBody(a: HrEssAnnouncementDto): string {
    return this.i18n.lang() === 'ar' ? a.bodyAr : a.bodyEn || a.bodyAr;
  }

  protected announcementAccentClass(accent: HrEssAnnouncementDto['accent']): string {
    if (accent === 'secondary') {
      return 'ess-announcement--secondary';
    }
    if (accent === 'neutral') {
      return 'ess-announcement--neutral';
    }
    return 'ess-announcement--primary';
  }
}
