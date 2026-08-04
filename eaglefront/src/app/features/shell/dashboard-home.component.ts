import { toastPermissionWarning } from '../../core/ui/toast-feedback.util';
import { ToastService } from '../../core/ui/toast.service';
import { HttpErrorResponse } from '@angular/common/http';
import { createToastErrorSignal } from '../../core/ui/transient-message.util';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  afterNextRender,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink, ActivatedRoute } from '@angular/router';
import { forkJoin, of } from 'rxjs';
import { map } from 'rxjs/operators';
import { finalize } from 'rxjs/operators';
import { AuthService } from '../../core/auth/auth.service';
import { DashboardService } from '../../core/dashboard/dashboard.service';
import type {
  DashboardChartBarDto,
  DashboardChartDto,
  DashboardKpiCardDto,
  DashboardSectionDto,
  DashboardSubLabelTone,
  DashboardTableCellDto,
  DashboardTableColumnDto,
} from '../../core/dashboard/dashboard.model';
import { formatMoney } from '../partners/partner.util';
import { userDisplayName } from '../../core/identity/user-display';
import { ApiBusinessError } from '../../core/errors/api-business.error';
import { AuditLogService } from '../../core/audit-log/audit-log.service';
import { buildAuditLogFallbackMessage } from '../../core/audit-log/audit-log-message.util';
import type { AuditActionType, AuditLogRowDto } from '../../core/audit-log/audit-log.model';
import { I18nService } from '../../core/i18n/i18n.service';
import { TranslatePipe } from '../../core/i18n/translate.pipe';
import { StyleVariantService } from '../../core/theme/style-variant.service';
import { isModernDashboardStyle } from '../../core/theme/appearance.util';
import { LumBarChartComponent } from '../../core/dashboard/luminous/lum-bar-chart.component';
import { LumKpiCardComponent } from '../../core/dashboard/luminous/lum-kpi-card.component';
import { LumLineChartComponent } from '../../core/dashboard/luminous/lum-line-chart.component';
import {
  lumFinanceKpiToneByIndex,
  lumKpiToneByIndex,
  type LumChartBar,
  type LumGroupedBar,
  type LumKpiTone,
} from '../../core/dashboard/luminous/lum-chart.util';
import { formatNotificationRelativeTime } from '../../core/notifications/notification-time.util';
import {
  NotificationsService,
  type UserNotificationDto,
} from '../../core/notifications/notifications.service';
import { buildEaglePermissionCode } from '../../core/permissions/permission-catalog';

const DASHBOARD_VIEW_PERMISSION = buildEaglePermissionCode('core.dashboard', 'View');

/** Home dashboard section order: financial and sales first. */
const HOME_SECTION_ORDER: Record<string, number> = {
  executive: 0,
  sales: 1,
  treasury: 2,
  accounting: 3,
  reports: 4,
  manager: 5,
  purchasing: 10,
  warehouse: 11,
  hr: 12,
  projects: 13,
  maintenance: 20,
};

@Component({
  selector: 'app-dashboard-home',
  imports: [RouterLink, TranslatePipe, LumKpiCardComponent, LumBarChartComponent, LumLineChartComponent],
  templateUrl: './dashboard-home.component.html',
  styleUrl: './dashboard-home.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DashboardHomeComponent {
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  protected readonly i18n = inject(I18nService);
  private readonly auth = inject(AuthService);
  private readonly dashboardApi = inject(DashboardService);
  private readonly notificationsApi = inject(NotificationsService);
  private readonly auditLogApi = inject(AuditLogService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly route = inject(ActivatedRoute);
  private readonly styleVariant = inject(StyleVariantService);

  protected readonly isLuminous = computed(() => isModernDashboardStyle(this.styleVariant.variant()));

  protected readonly moduleKey = signal<string | null>(
    (this.route.snapshot.data['moduleKey'] as string | undefined) ?? null,
  );
  protected readonly isModuleMode = computed(() => !!this.moduleKey());

  protected readonly loading = signal(false);
  protected readonly notificationsLoading = signal(false);
  protected readonly activityLogsLoading = signal(false);
  protected readonly sections = signal<DashboardSectionDto[]>([]);
  protected readonly notifications = signal<UserNotificationDto[]>([]);
  protected readonly activityLogs = signal<AuditLogRowDto[]>([]);

  protected readonly user = this.auth.user;
  protected readonly lang = computed(() => this.i18n.lang());

  protected readonly displayName = computed(() => {
    const u = this.user();
    if (!u) {
      return '';
    }
    return userDisplayName(u, this.lang());
  });

  protected readonly primarySection = computed(() => {
    const secs = this.sections();
    return secs.find((s) => s.profileKey === 'executive') ?? secs[0] ?? null;
  });

  protected readonly secondarySection = computed(() => {
    const secs = this.sections();
    if (secs.length < 2) {
      return null;
    }
    const primary = this.primarySection();
    return secs.find((s) => s !== primary) ?? secs[1] ?? null;
  });

  protected readonly quickActions = [
    { icon: 'folder_open', labelKey: 'dashboard.lum.quickProject', route: '/app/projects' },
    { icon: 'receipt_long', labelKey: 'dashboard.lum.quickInvoice', route: '/app/sales/invoices' },
    { icon: 'person_add', labelKey: 'dashboard.lum.quickStaff', route: '/app/hr/employees' },
    { icon: 'analytics', labelKey: 'dashboard.lum.quickReports', route: '/app/accounting-reports' },
  ] as const;

  constructor() {
    effect(() => {
      if (!this.hasViewPermission()) {
        toastPermissionWarning(
          this.toast,
          this.i18n.translate('dashboard.noPermission'),
          'dashboard-home-perm-0',
        );
      }
    });

    afterNextRender(() => this.load());
  }

  protected hasViewPermission(): boolean {
    return this.can(DASHBOARD_VIEW_PERMISSION);
  }

  private can(permission: string): boolean {
    return this.auth.hasPermission(permission) || this.auth.tokenHasPermission(permission);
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

  protected kpiLabel(card: { labelAr: string; labelEn: string }): string {
    return this.lang() === 'ar' ? card.labelAr : card.labelEn;
  }

  protected kpiSubLabel(card: {
    subLabelAr?: string | null;
    subLabelEn?: string | null;
  }): string | null {
    const text = this.lang() === 'ar' ? card.subLabelAr : card.subLabelEn;
    return text?.trim() ? text : null;
  }

  protected kpiValue(card: DashboardKpiCardDto): string {
    if (card.valueKind === 'money' && card.amount != null) {
      return formatMoney(card.amount, this.lang());
    }
    return String(card.value);
  }

  protected isFinancialSection(section: DashboardSectionDto): boolean {
    return (
      section.profileKey === 'executive'
      || section.profileKey === 'treasury'
      || section.profileKey === 'accounting'
      || section.profileKey === 'reports'
    );
  }

  protected isQuadKpiSection(section: DashboardSectionDto): boolean {
    return section.profileKey === 'executive' || section.kpiCards.length >= 4;
  }

  protected sortedKpiCards(section: DashboardSectionDto): DashboardKpiCardDto[] {
    if (!this.isFinancialSection(section)) {
      return section.kpiCards;
    }
    const money = section.kpiCards.filter((c) => c.valueKind === 'money');
    const rest = section.kpiCards.filter((c) => c.valueKind !== 'money');
    return [...money, ...rest];
  }

  protected isMoneyKpi(card: DashboardKpiCardDto): boolean {
    return card.valueKind === 'money';
  }

  private static readonly chartMaxPx = 11 * 16;

  protected chartBarHeightPx(bars: DashboardChartBarDto[], value: number): number {
    const max = Math.max(...bars.map((b) => b.value), 1);
    if (value <= 0) {
      return 4;
    }
    return Math.max(8, Math.round((value / max) * DashboardHomeComponent.chartMaxPx));
  }

  protected chartBarHeight(bars: DashboardChartBarDto[], value: number): number {
    return this.chartBarHeightPx(bars, value);
  }

  protected chartBarHeightPercent(bars: DashboardChartBarDto[], value: number): number {
    const max = Math.max(...bars.map((b) => b.value), 1);
    if (value <= 0) {
      return 4;
    }
    return Math.max(8, Math.round((value / max) * 100));
  }

  protected chartBarClass(index: number, section: DashboardSectionDto): string {
    if (!this.isFinancialSection(section)) {
      return 'dashboard-home__chart-bar--primary';
    }
    const tones = ['primary', 'secondary', 'tertiary', 'accent', 'muted'];
    return `dashboard-home__chart-bar--${tones[index % tones.length]}`;
  }

  protected hasChart(section: DashboardSectionDto): boolean {
    return !!section.chart && section.chart.bars.length > 0;
  }

  protected tableTitle(table: { titleAr: string; titleEn: string }): string {
    return this.lang() === 'ar' ? table.titleAr : table.titleEn;
  }

  protected columnLabel(column: DashboardTableColumnDto): string {
    return this.lang() === 'ar' ? column.labelAr : column.labelEn;
  }

  protected cellText(cell: DashboardTableCellDto | undefined): string {
    if (!cell) {
      return '—';
    }
    return this.lang() === 'ar' ? cell.textAr : cell.textEn;
  }

  protected notificationTitle(n: UserNotificationDto): string {
    return this.lang() === 'ar' ? n.titleAr : n.titleEn;
  }

  protected notificationTime(n: UserNotificationDto): string {
    return formatNotificationRelativeTime(n.createdAt, this.lang());
  }

  protected notificationIcon(n: UserNotificationDto): string {
    if (n.priority >= 3) {
      return 'warning';
    }
    if (n.type === 2) {
      return 'check_circle';
    }
    if (n.type === 3) {
      return 'mail';
    }
    return 'info';
  }

  protected notificationTone(n: UserNotificationDto): DashboardSubLabelTone {
    if (n.priority >= 3) {
      return 'warning';
    }
    if (n.type === 2) {
      return 'success';
    }
    return 'muted';
  }

  protected chartTitle(chart: DashboardChartDto): string {
    return this.lang() === 'ar' ? chart.titleAr : chart.titleEn;
  }

  protected chartBarLabel(bar: DashboardChartBarDto): string {
    return this.lang() === 'ar' ? bar.labelAr : bar.labelEn;
  }

  protected chartBarValue(bar: DashboardChartBarDto, section: DashboardSectionDto): string {
    if (this.isFinancialSection(section)) {
      return formatMoney(bar.value, this.lang());
    }
    return String(bar.value);
  }

  protected activityLogTitle(row: AuditLogRowDto): string {
    const localized = this.lang() === 'ar' ? row.messageAr?.trim() : row.messageEn?.trim();
    return localized || buildAuditLogFallbackMessage(row, this.lang());
  }

  protected activityLogUser(row: AuditLogRowDto): string {
    if (this.lang() === 'ar') {
      return row.userDisplayNameAr?.trim() || row.userDisplayName?.trim() || this.i18n.translate('auditLog.unknownUser');
    }
    return row.userDisplayName?.trim() || row.userDisplayNameAr?.trim() || this.i18n.translate('auditLog.unknownUser');
  }

  protected activityLogTime(row: AuditLogRowDto): string {
    return formatNotificationRelativeTime(row.occurredAt, this.lang());
  }

  protected activityLogIcon(actionType: AuditActionType): string {
    switch (actionType) {
      case 'Create':
        return 'add_circle';
      case 'Delete':
        return 'delete';
      case 'Update':
        return 'edit';
      case 'Approve':
        return 'check_circle';
      case 'Reject':
        return 'cancel';
      case 'Post':
        return 'upload';
      default:
        return 'swap_horiz';
    }
  }

  protected activityLogTone(actionType: AuditActionType): DashboardSubLabelTone {
    switch (actionType) {
      case 'Create':
      case 'Approve':
        return 'success';
      case 'Delete':
      case 'Reject':
        return 'danger';
      case 'Update':
      case 'Post':
        return 'warning';
      default:
        return 'muted';
    }
  }

  protected hasAuditLogPermission(): boolean {
    return this.can('reports.view.view');
  }

  protected kpiIconClass(index: number, card: DashboardKpiCardDto): string {
    if (card.valueKind === 'money') {
      return 'mtd-stat-card__icon--light';
    }
    const tones = [
      '',
      'mtd-stat-card__icon--progress',
      'mtd-stat-card__icon--waiting',
      'mtd-stat-card__icon--ready',
      'mtd-stat-card__icon--parts',
      'mtd-stat-card__icon--delayed',
    ];
    return tones[index % tones.length] ?? '';
  }

  protected subLabelClass(tone: DashboardSubLabelTone | null | undefined): string {
    if (!tone) {
      return 'mtd-stat-card__hint';
    }
    return `mtd-stat-card__hint mtd-stat-card__hint--${tone}`;
  }

  protected heroStatusText(section: DashboardSectionDto): string {
    const pending = section.kpiCards.find(
      (c) =>
        c.labelEn.toLowerCase().includes('approv')
        || c.labelAr.includes('مواف')
        || c.labelAr.includes('اعتماد'),
    );
    if (pending) {
      return this.i18n.translate('dashboard.lum.heroStatus', { count: pending.value });
    }
    return this.sectionSubtitle(section);
  }

  protected badgeClass(tone: DashboardSubLabelTone | null | undefined): string {
    if (!tone) {
      return 'dashboard-home__badge';
    }
    return `dashboard-home__badge dashboard-home__badge--${tone}`;
  }

  protected lumKpiTone(index: number): LumKpiTone {
    if (this.styleVariant.variant() === 'emerald') {
      return 'neutral';
    }
    return lumKpiToneByIndex(index);
  }

  protected kpiCardLimit(): number {
    return this.styleVariant.variant() === 'emerald' ? 4 : 3;
  }

  protected lumFinanceKpiTone(index: number): LumKpiTone {
    return lumFinanceKpiToneByIndex(index);
  }

  protected lumKpiBadgeTone(card: DashboardKpiCardDto): 'up' | 'down' | null {
    const badge = this.lumKpiBadge(card);
    return badge === 'up' || badge === 'down' ? badge : null;
  }

  protected toLumBars(bars: DashboardChartBarDto[]): LumChartBar[] {
    return bars.map((bar) => ({ label: this.chartBarLabel(bar), value: bar.value }));
  }

  protected toGroupedBars(bars: DashboardChartBarDto[], factor = 0.72): LumGroupedBar[] {
    return bars.map((bar) => ({
      label: this.chartBarLabel(bar),
      values: [bar.value * factor, bar.value],
    }));
  }

  protected lumKpiBadge(card: DashboardKpiCardDto): string | null {
    const sub = this.kpiSubLabel(card);
    if (!sub) {
      return null;
    }
    if (card.subLabelTone === 'danger' || sub.trim().startsWith('-')) {
      return 'down';
    }
    if (card.subLabelTone === 'success' || sub.includes('+')) {
      return 'up';
    }
    return null;
  }

  protected lumModuleLayout(): 'inventory' | 'finance' | 'hr' | 'default' {
    const key = this.moduleKey();
    if (key === 'warehouse') {
      return 'inventory';
    }
    if (key === 'hr') {
      return 'hr';
    }
    if (key === 'accounting' || key === 'treasury' || key === 'reports' || key === 'executive') {
      return 'finance';
    }
    return 'default';
  }

  protected recentActivityItems(): Array<
    | { kind: 'log'; id: string; title: string; meta: string; tone: DashboardSubLabelTone; icon: string; badge?: string }
    | { kind: 'notif'; id: string; title: string; meta: string; tone: DashboardSubLabelTone; icon: string; badge?: string }
  > {
    const items: Array<{
      kind: 'log' | 'notif';
      id: string;
      title: string;
      meta: string;
      tone: DashboardSubLabelTone;
      icon: string;
      badge?: string;
    }> = [];
    for (const log of this.activityLogs().slice(0, 3)) {
      items.push({
        kind: 'log',
        id: log.publicId,
        title: this.activityLogTitle(log),
        meta: `${this.activityLogUser(log)} · ${this.activityLogTime(log)}`,
        tone: this.activityLogTone(log.actionType),
        icon: this.activityLogIcon(log.actionType),
      });
    }
    for (const n of this.notifications().slice(0, 3 - items.length)) {
      items.push({
        kind: 'notif',
        id: n.publicId,
        title: this.notificationTitle(n),
        meta: this.notificationTime(n),
        tone: this.notificationTone(n),
        icon: this.notificationIcon(n),
        badge: n.priority >= 3 ? this.i18n.translate('dashboard.lum.badgeUrgent') : undefined,
      });
    }
    return items;
  }

  private load(): void {
    if (!this.hasViewPermission()) {
      return;
    }

    this.loading.set(true);
    this.notificationsLoading.set(true);
    this.activityLogsLoading.set(true);

    forkJoin({
      dashboard: this.moduleKey()
        ? this.dashboardApi.getModuleDashboard(this.moduleKey()!)
        : this.dashboardApi.getDashboard(),
      notifications: this.notificationsApi.getTop(),
      activityLogs:
        !this.isModuleMode() && this.hasAuditLogPermission()
          ? this.auditLogApi.listPaged({ pageNumber: 1, pageSize: 4 }).pipe(map((page) => page.items ?? []))
          : of([] as AuditLogRowDto[]),
    })
      .pipe(
        finalize(() => {
          this.loading.set(false);
          this.notificationsLoading.set(false);
          this.activityLogsLoading.set(false);
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: ({ dashboard, notifications, activityLogs }) => {
          const orderedSections = this.isModuleMode()
            ? dashboard.sections
            : this.sortHomeSections(dashboard.sections);
          this.sections.set(orderedSections);
          this.notifications.set(notifications);
          this.activityLogs.set(activityLogs);
        },
        error: (err: unknown) => this.error.set(this.resolveError(err)),
      });
  }

  private sortHomeSections(sections: DashboardSectionDto[]): DashboardSectionDto[] {
    return [...sections].sort(
      (a, b) =>
        (HOME_SECTION_ORDER[a.profileKey] ?? 50) - (HOME_SECTION_ORDER[b.profileKey] ?? 50),
    );
  }

  private resolveError(err: unknown): string {
    if (err instanceof ApiBusinessError) {
      return err.message;
    }
    if (err instanceof HttpErrorResponse && err.status === 403) {
      return this.i18n.translate('dashboard.errorForbidden');
    }
    return this.i18n.translate('dashboard.loadError');
  }
}
