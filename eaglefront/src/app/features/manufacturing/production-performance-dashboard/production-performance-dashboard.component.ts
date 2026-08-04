import { toastPermissionWarning } from '../../../core/ui/toast-feedback.util';
import { ToastService } from '../../../core/ui/toast.service';
import { DecimalPipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { createToastErrorSignal } from '../../../core/ui/transient-message.util';
import { ChangeDetectionStrategy,
  Component,
  DestroyRef,
  afterNextRender,
  computed,
  inject,
  signal, effect } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { catchError, finalize, of } from 'rxjs';
import { ApiBusinessError } from '../../../core/errors/api-business.error';
import { AuthService } from '../../../core/auth/auth.service';
import { TokenStore } from '../../../core/auth/token-store.service';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import {
  authHasManufacturingReportExportPermission,
  authHasManufacturingReportViewPermission,
} from '../../../core/manufacturing/manufacturing-report-permissions';
import { ManufacturingReportsService } from '../../../core/manufacturing/manufacturing-reports.service';
import type {
  ProductionDashboardPeriodDays,
  ProductionPerformanceDashboardDto,
} from '../../../core/manufacturing/production-performance-dashboard.model';
import {
  productionDashboardChartBarHeight,
  productionDashboardChartMax,
  productionDashboardDayLabel,
  productionDashboardFormatTrend,
  productionDashboardLocalizedName,
  productionDashboardMaintenanceKindClass,
  productionDashboardMaintenanceKindKey,
  productionDashboardOeeBarClass,
  productionDashboardScrapTagClass,
  productionDashboardTrendClass,
} from './production-performance-dashboard.util';
import { StyleVariantService } from '../../../core/theme/style-variant.service';
import { isModernDashboardStyle } from '../../../core/theme/appearance.util';
import { LumBarChartComponent } from '../../../core/dashboard/luminous/lum-bar-chart.component';
import { LumKpiCardComponent } from '../../../core/dashboard/luminous/lum-kpi-card.component';
import { lumKpiToneByIndex, type LumGroupedBar, type LumKpiTone } from '../../../core/dashboard/luminous/lum-chart.util';

@Component({
  selector: 'app-production-performance-dashboard',
  imports: [TranslatePipe, DecimalPipe, RouterLink, LumKpiCardComponent, LumBarChartComponent],
  templateUrl: './production-performance-dashboard.component.html',
  styleUrl: './production-performance-dashboard.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProductionPerformanceDashboardComponent {
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  protected readonly i18n = inject(I18nService);
  private readonly auth = inject(AuthService);
  private readonly tokenStore = inject(TokenStore);
  private readonly api = inject(ManufacturingReportsService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly styleVariant = inject(StyleVariantService);

  protected readonly periods: readonly ProductionDashboardPeriodDays[] = [7, 14, 30, 60, 90];
  protected readonly activePeriod = signal<ProductionDashboardPeriodDays>(30);
  protected readonly loading = signal(true);
  protected readonly dashboard = signal<ProductionPerformanceDashboardDto | null>(null);
  protected readonly isLuminous = computed(() => isModernDashboardStyle(this.styleVariant.variant()));

  protected readonly chartMax = computed(() =>
    productionDashboardChartMax(this.dashboard()?.dailyProduction ?? []),
  );

  protected readonly localizedName = productionDashboardLocalizedName;
  protected readonly dayLabel = productionDashboardDayLabel;
  protected readonly trendClass = productionDashboardTrendClass;
  protected readonly oeeBarClass = productionDashboardOeeBarClass;
  protected readonly chartBarHeight = productionDashboardChartBarHeight;
  protected readonly maintenanceKindKey = productionDashboardMaintenanceKindKey;
  protected readonly maintenanceKindClass = productionDashboardMaintenanceKindClass;
  protected readonly scrapTagClass = productionDashboardScrapTagClass;
  protected readonly formatTrend = productionDashboardFormatTrend;

  protected lumKpiTone(index: number): LumKpiTone {
    return lumKpiToneByIndex(index);
  }

  protected productionGroupedBars(d: ProductionPerformanceDashboardDto): LumGroupedBar[] {
    return d.dailyProduction.map((point) => ({
      label: this.dayLabel(this.i18n, point),
      values: [point.targetQty, point.actualQty],
    }));
  }

  protected trendBadgeTone(percent: number | null | undefined, invert = false): 'up' | 'down' | null {
    if (percent == null || percent === 0) {
      return null;
    }
    const positive = invert ? percent < 0 : percent > 0;
    return positive ? 'up' : 'down';
  }

  constructor() {
    effect(() => {
      if (!this.hasViewPermission()) {
        toastPermissionWarning(this.toast, this.i18n.translate('manufacturingProductionPerformanceDashboard.noPermission'), 'production-performance-dashboard-perm-0');
      }
    });

    afterNextRender(() => this.load());
  }

  protected hasViewPermission(): boolean {
    return authHasManufacturingReportViewPermission(this.auth);
  }

  protected hasExportPermission(): boolean {
    return authHasManufacturingReportExportPermission(this.auth);
  }

  protected setPeriod(period: ProductionDashboardPeriodDays): void {
    if (this.activePeriod() === period) {
      return;
    }
    this.activePeriod.set(period);
    this.load();
  }

  protected periodLabel(period: ProductionDashboardPeriodDays): string {
    return this.i18n.translate(`manufacturingProductionPerformanceDashboard.period${period}`);
  }

  protected refresh(): void {
    this.load();
  }

  protected exportReport(): void {
    const data = this.dashboard();
    if (!data || !this.hasExportPermission()) {
      return;
    }

    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `production-performance-${data.fromDate}-${data.toDate}.json`;
    anchor.click();
    URL.revokeObjectURL(url);
  }

  private load(): void {
    if (!this.hasViewPermission()) {
      this.loading.set(false);
      return;
    }

    const branchId = this.tokenStore.getBranchPublicId();
    if (!branchId) {
      this.loading.set(false);
      this.error.set(this.i18n.translate('manufacturingProductionPerformanceDashboard.noBranch'));
      return;
    }

    this.loading.set(true);
    this.api
      .getProductionPerformanceDashboard(branchId, this.activePeriod())
      .pipe(
        catchError((err: unknown) => {
          this.error.set(this.resolveError(err));
          return of(null);
        }),
        finalize(() => this.loading.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((data) => this.dashboard.set(data));
  }

  private resolveError(err: unknown): string {
    if (err instanceof ApiBusinessError) {
      return err.message;
    }
    if (err instanceof HttpErrorResponse && err.status === 403) {
      return this.i18n.translate('manufacturingProductionPerformanceDashboard.errorForbidden');
    }
    return this.i18n.translate('manufacturingProductionPerformanceDashboard.loadError');
  }
}
