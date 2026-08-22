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
  OeeDashboardDto,
  OeeReportPeriodPreset,
  OeeWorkCenterRowDto,
} from '../../../core/manufacturing/oee-report.model';
import {
  oeeReportAlertClass,
  oeeReportDownloadCsv,
  oeeReportExportCsv,
  oeeReportFormatTrend,
  oeeReportLocalizedAlertMessage,
  oeeReportLocalizedName,
  oeeReportOeeBadgeClass,
  oeeReportOeeBarClass,
  oeeReportPeriodRange,
  oeeReportRelativeTime,
  oeeReportStatusClass,
  oeeReportStatusKey,
  oeeReportTrendBarHeight,
  oeeReportTrendChartMax,
  oeeReportTrendClass,
} from './oee-report.util';

interface OeeDisplayRow extends OeeWorkCenterRowDto {
  workCenterLabel: string;
}

@Component({
  selector: 'app-oee-report',
  imports: [TranslatePipe, DecimalPipe],
  templateUrl: './oee-report.component.html',
  styleUrls: ['../../accounting-reports/rep-shared.scss', './oee-report.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class OeeReportComponent {
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  protected readonly i18n = inject(I18nService);
  private readonly auth = inject(AuthService);
  private readonly tokenStore = inject(TokenStore);
  private readonly api = inject(ManufacturingReportsService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly periodPresets: readonly OeeReportPeriodPreset[] = [
    'today',
    'last7Days',
    'last30Days',
  ];

  protected readonly pageSize = 10;
  protected readonly searchInput = signal('');
  protected readonly activePeriod = signal<OeeReportPeriodPreset>('today');
  protected readonly pageIndex = signal(0);

  protected readonly loading = signal(true);
  protected readonly dashboard = signal<OeeDashboardDto | null>(null);

  private searchDebounceId?: ReturnType<typeof setTimeout>;

  protected readonly displayRows = computed((): OeeDisplayRow[] => {
    const data = this.dashboard();
    if (!data) {
      return [];
    }

    return data.items.items.map((row) => ({
      ...row,
      workCenterLabel: oeeReportLocalizedName(
        this.i18n,
        row.workCenterNameAr,
        row.workCenterNameEn,
      ),
    }));
  });

  protected readonly pageSlice = computed(() => {
    const data = this.dashboard();
    const total = data?.items.totalCount ?? 0;
    const idx = this.pageIndex();
    const slice = this.displayRows();
    if (total === 0) {
      return { from: 0, to: 0, idx, slice };
    }
    const from = idx * this.pageSize + 1;
    const to = Math.min(total, (idx + 1) * this.pageSize);
    return { from, to, idx, slice };
  });

  protected readonly pageNumbers = computed(() => {
    const n = this.dashboard()?.items.totalPages ?? 0;
    if (n <= 0) {
      return [];
    }
    const maxButtons = 7;
    if (n <= maxButtons) {
      return Array.from({ length: n }, (_, i) => i + 1);
    }
    const current = this.pageSlice().idx + 1;
    const start = Math.max(1, current - 2);
    const end = Math.min(n, start + maxButtons - 1);
    return Array.from({ length: end - start + 1 }, (_, i) => start + i);
  });

  protected readonly tableFooterUtilization = computed(() => {
    const rows = this.displayRows();
    if (rows.length === 0) {
      return null;
    }
    const sum = rows.reduce((acc, row) => acc + row.utilizationPercent, 0);
    return sum / rows.length;
  });

  protected readonly trendChartMax = computed(() =>
    oeeReportTrendChartMax(this.dashboard()?.trend ?? []),
  );

  protected readonly gaugeStyle = computed(() => {
    const percent = this.dashboard()?.summary.averageOeePercent ?? 0;
    const clamped = Math.max(0, Math.min(100, percent));
    return {
      background: `conic-gradient(var(--color-primary) ${clamped * 3.6}deg, var(--color-surface-container-high) 0deg)`,
    };
  });

  protected readonly localizedName = oeeReportLocalizedName;
  protected readonly statusKey = oeeReportStatusKey;
  protected readonly statusClass = oeeReportStatusClass;
  protected readonly oeeBadgeClass = oeeReportOeeBadgeClass;
  protected readonly oeeBarClass = oeeReportOeeBarClass;
  protected readonly alertClass = oeeReportAlertClass;
  protected readonly alertMessage = oeeReportLocalizedAlertMessage;
  protected readonly trendBarHeight = oeeReportTrendBarHeight;
  protected readonly trendClass = oeeReportTrendClass;
  protected readonly formatTrend = oeeReportFormatTrend;
  protected readonly relativeTime = oeeReportRelativeTime;

  constructor() {
    effect(() => {
      if (!this.hasViewPermission()) {
        toastPermissionWarning(this.toast, this.i18n.translate('manufacturingOeeReport.noPermission'), 'oee-report-perm-0');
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

  protected periodLabel(preset: OeeReportPeriodPreset): string {
    return this.i18n.translate(`manufacturingOeeReport.period${preset}`);
  }

  protected setPeriod(preset: OeeReportPeriodPreset): void {
    if (this.activePeriod() === preset) {
      return;
    }
    this.activePeriod.set(preset);
    this.pageIndex.set(0);
    this.load();
  }

  protected onSearchInput(value: string): void {
    this.searchInput.set(value);
    if (this.searchDebounceId) {
      clearTimeout(this.searchDebounceId);
    }
    this.searchDebounceId = setTimeout(() => {
      this.pageIndex.set(0);
      this.load();
    }, 350);
  }

  protected refresh(): void {
    this.load();
  }

  protected exportReport(): void {
    const data = this.dashboard();
    if (!data || !this.hasExportPermission()) {
      return;
    }

    const headers = [
      this.i18n.translate('manufacturingOeeReport.exportColCode'),
      this.i18n.translate('manufacturingOeeReport.exportColWorkCenter'),
      this.i18n.translate('manufacturingOeeReport.exportColStatus'),
      this.i18n.translate('manufacturingOeeReport.exportColUtilization'),
      this.i18n.translate('manufacturingOeeReport.exportColAvailability'),
      this.i18n.translate('manufacturingOeeReport.exportColPerformance'),
      this.i18n.translate('manufacturingOeeReport.exportColQuality'),
      this.i18n.translate('manufacturingOeeReport.exportColOee'),
    ];

    const csv = oeeReportExportCsv(data.items.items, this.i18n, headers);
    oeeReportDownloadCsv(`oee-report-${new Date().toISOString().slice(0, 10)}.csv`, csv);
  }

  protected goToPage(page: number): void {
    const totalPages = this.dashboard()?.items.totalPages ?? 0;
    if (page < 1 || page > totalPages || page === this.pageIndex() + 1) {
      return;
    }
    this.pageIndex.set(page - 1);
    this.load();
  }

  private load(): void {
    if (!this.hasViewPermission()) {
      this.loading.set(false);
      return;
    }

    const branchId = this.tokenStore.getBranchPublicId();
    if (!branchId) {
      this.loading.set(false);
      this.error.set(this.i18n.translate('manufacturingOeeReport.noBranch'));
      return;
    }

    const range = oeeReportPeriodRange(this.activePeriod());

    this.loading.set(true);
    this.api
      .getOeeDashboard({
        branchPublicId: branchId,
        fromDate: range.fromDate,
        toDate: range.toDate,
        search: this.searchInput().trim() || null,
        pageNumber: this.pageIndex() + 1,
        pageSize: this.pageSize,
      })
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
      return this.i18n.translate('manufacturingOeeReport.errorForbidden');
    }
    return this.i18n.translate('manufacturingOeeReport.loadError');
  }
}
