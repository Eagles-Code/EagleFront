import { toastPermissionWarning } from '../../../core/ui/toast-feedback.util';
import { ToastService } from '../../../core/ui/toast.service';
import { createToastErrorSignal } from '../../../core/ui/transient-message.util';
import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { catchError, of } from 'rxjs';
import { AuthService } from '../../../core/auth/auth.service';
import { DashboardService } from '../../../core/dashboard/dashboard.service';
import type {
  DashboardChartBarDto,
  DashboardKpiCardDto,
  DashboardSectionDto,
  DashboardSubLabelTone,
  DashboardTableCellDto,
  DashboardTableColumnDto,
  DashboardTableDto,
} from '../../../core/dashboard/dashboard.model';
import { HrBentoCardComponent } from '../design/hr-bento-card/hr-bento-card.component';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import { buildEaglePermissionCode } from '../../../core/permissions/permission-catalog';

const DASHBOARD_VIEW_PERMISSION = buildEaglePermissionCode('core.dashboard', 'View');

type HrMgmtQuickLink = {
  route: string;
  icon: string;
  labelKey: string;
};

@Component({
  selector: 'app-hr-management-dashboard',
  imports: [RouterLink, TranslatePipe, HrBentoCardComponent],
  templateUrl: './hr-management-dashboard.component.html',
  styleUrls: ['./hr-management-dashboard.component.scss', '../design/hr-design-shared.scss'],
  host: { class: 'hr-theme--enterprise' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HrManagementDashboardComponent {
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  protected readonly i18n = inject(I18nService);
  private readonly auth = inject(AuthService);
  private readonly dashboardApi = inject(DashboardService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly loading = signal(false);
  protected readonly section = signal<DashboardSectionDto | null>(null);
  protected readonly lang = computed(() => this.i18n.lang());

  protected readonly quickLinks: readonly HrMgmtQuickLink[] = [
    { route: '/app/hr/employees', icon: 'badge', labelKey: 'hrMgmt.quickEmployees' },
    { route: '/app/hr/attendance', icon: 'schedule', labelKey: 'hrMgmt.quickAttendance' },
    { route: '/app/hr/leave-requests', icon: 'event_busy', labelKey: 'hrMgmt.quickLeave' },
    { route: '/app/hr/payroll', icon: 'payments', labelKey: 'hrMgmt.quickPayroll' },
    { route: '/app/hr/reports', icon: 'analytics', labelKey: 'hrMgmt.quickReports' },
    { route: '/app/hr/settings', icon: 'settings', labelKey: 'hrMgmt.quickSettings' },
  ];

  protected readonly pendingLinks: readonly HrMgmtQuickLink[] = [
    { route: '/app/hr/approvals', icon: 'task_alt', labelKey: 'hrMgmt.pendingApprovals' },
    { route: '/app/hr/leave-requests', icon: 'pending_actions', labelKey: 'hrMgmt.pendingLeave' },
  ];

  constructor() {
    effect(() => {
      if (!this.hasViewPermission()) {
        toastPermissionWarning(
          this.toast,
          this.i18n.translate('dashboard.noPermission'),
          'hr-mgmt-dashboard-perm-0',
        );
      }
    });

    afterNextRender(() => this.load());
  }

  protected hasViewPermission(): boolean {
    return this.auth.hasPermission(DASHBOARD_VIEW_PERMISSION) || this.auth.tokenHasPermission(DASHBOARD_VIEW_PERMISSION);
  }

  protected refresh(): void {
    this.load();
  }

  protected sectionTitle(section: DashboardSectionDto): string {
    return this.lang() === 'ar' ? section.titleAr : section.titleEn;
  }

  protected sectionSubtitle(section: DashboardSectionDto): string {
    return this.lang() === 'ar' ? section.subtitleAr : section.subtitleEn;
  }

  protected kpiLabel(card: DashboardKpiCardDto): string {
    return this.lang() === 'ar' ? card.labelAr : card.labelEn;
  }

  protected kpiValue(card: DashboardKpiCardDto): string {
    return String(card.value);
  }

  protected kpiVariant(index: number): 'leave' | 'attendance' | 'payroll-primary' | 'payroll-pending' {
    const variants = ['leave', 'attendance', 'payroll-primary', 'payroll-pending'] as const;
    return variants[index % variants.length];
  }

  protected chartTitle(chart: { titleAr: string; titleEn: string }): string {
    return this.lang() === 'ar' ? chart.titleAr : chart.titleEn;
  }

  protected tableTitle(table: DashboardTableDto): string {
    return this.lang() === 'ar' ? table.titleAr : table.titleEn;
  }

  protected columnLabel(col: DashboardTableColumnDto): string {
    return this.lang() === 'ar' ? col.labelAr : col.labelEn;
  }

  protected cellText(cell: DashboardTableCellDto | undefined): string {
    if (!cell) {
      return '—';
    }
    return this.lang() === 'ar' ? cell.textAr : cell.textEn || cell.textAr;
  }

  protected badgeClass(tone: DashboardSubLabelTone | null | undefined): string {
    switch (tone) {
      case 'danger':
        return 'hr-status-chip hr-status-chip--rejected';
      case 'success':
        return 'hr-status-chip hr-status-chip--approved';
      case 'warning':
        return 'hr-status-chip hr-status-chip--pending';
      default:
        return 'hr-status-chip hr-status-chip--draft';
    }
  }

  protected chartBarHeight(bars: DashboardChartBarDto[], value: number): number {
    const max = Math.max(...bars.map((b) => b.value), 1);
    if (value <= 0) {
      return 4;
    }
    return Math.max(8, Math.round((value / max) * 100));
  }

  protected chartBarLabel(bar: DashboardChartBarDto): string {
    return this.lang() === 'ar' ? bar.labelAr : bar.labelEn || bar.labelAr;
  }

  private load(): void {
    if (!this.hasViewPermission()) {
      return;
    }
    this.loading.set(true);
    this.dashboardApi
      .getModuleDashboard('hr')
      .pipe(
        catchError(() => {
          this.error.set(this.i18n.translate('dashboard.loadError'));
          return of({ sections: [] });
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((dto) => {
        this.section.set(dto.sections[0] ?? null);
        this.loading.set(false);
      });
  }
}
