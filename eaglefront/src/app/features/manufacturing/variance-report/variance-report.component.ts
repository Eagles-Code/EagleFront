import { toastPermissionWarning } from '../../../core/ui/toast-feedback.util';
import { DecimalFormatPipe } from '../../../core/currency';
import { AppPaginationNavComponent } from '../../../core/ui/app-pagination-nav.component';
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
import { CurrencyFormatService } from '../../../core/currency/currency-format.service';
import { DisplayFormatService } from '../../../core/format/display-format.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import {
  authHasManufacturingReportExportPermission,
  authHasManufacturingReportViewPermission,
} from '../../../core/manufacturing/manufacturing-report-permissions';
import { ManufacturingReportsService } from '../../../core/manufacturing/manufacturing-reports.service';
import {
  ProductionVarianceStatusGroup,
  type ProductionVarianceDashboardDto,
  type ProductionVariancePeriodPreset,
  type ProductionVarianceReportRowDto,
  type ProductionVarianceStatusGroupValue,
} from '../../../core/manufacturing/production-variance-report.model';
import {
  formatProductionCostAmount,
  formatProductionCostVarianceAmount,
  productionCostVarianceClass,
} from '../production-order-cost.util';
import {
  productionVarianceDownloadCsv,
  productionVarianceExportCsv,
  productionVarianceFilterTableRows,
  productionVarianceInsightKey,
  productionVarianceLocalizedName,
  productionVariancePercentArrow,
  productionVariancePercentBadgeClass,
  productionVariancePeriodRange,
  productionVarianceReasonBarClass,
  productionVarianceReasonLabelKey,
  productionVarianceTrendBarHeight,
  productionVarianceTrendChartMax,
} from './variance-report.util';

interface ProductionVarianceDisplayRow extends ProductionVarianceReportRowDto {
  productLabel: string;
}

@Component({
  selector: 'app-variance-report',
  imports: [TranslatePipe, DecimalPipe, RouterLink,
    AppPaginationNavComponent,
  
    DecimalFormatPipe,
  ],
  templateUrl: './variance-report.component.html',
  styleUrls: ['../../accounting-reports/rep-shared.scss', './variance-report.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class VarianceReportComponent {
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  protected readonly i18n = inject(I18nService);
  private readonly currencyFormat = inject(CurrencyFormatService);
  private readonly displayFormat = inject(DisplayFormatService);
  private readonly auth = inject(AuthService);
  private readonly tokenStore = inject(TokenStore);
  private readonly api = inject(ManufacturingReportsService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly ProductionVarianceStatusGroup = ProductionVarianceStatusGroup;
  protected readonly periodPresets: readonly ProductionVariancePeriodPreset[] = [
    'currentQuarter',
    'lastMonth',
    'currentYear',
    'last90Days',
  ];

  protected readonly pageSize = 10;
  protected readonly productSearchInput = signal('');
  protected readonly tableSearchInput = signal('');
  protected readonly activePeriod = signal<ProductionVariancePeriodPreset>('currentQuarter');
  protected readonly statusGroupFilter = signal<ProductionVarianceStatusGroupValue>(
    ProductionVarianceStatusGroup.All,
  );
  protected readonly pageIndex = signal(0);

  protected readonly loading = signal(true);
  protected readonly dashboard = signal<ProductionVarianceDashboardDto | null>(null);

  private searchDebounceId?: ReturnType<typeof setTimeout>;

  protected readonly displayRows = computed((): ProductionVarianceDisplayRow[] => {
    const data = this.dashboard();
    if (!data) {
      return [];
    }

    const filtered = productionVarianceFilterTableRows(
      data.items.items,
      this.tableSearchInput(),
      this.i18n,
    );

    return filtered.map((row) => ({
      ...row,
      productLabel: productionVarianceLocalizedName(this.i18n, row.productNameAr, row.productNameEn),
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

  protected readonly totalPages = computed(
    () => this.dashboard()?.items.totalPages ?? 0,
  );

  protected readonly trendChartMax = computed(() =>
    productionVarianceTrendChartMax(this.dashboard()?.weeklyTrend ?? []),
  );

  protected readonly localizedName = productionVarianceLocalizedName;
  protected readonly reasonLabelKey = productionVarianceReasonLabelKey;
  protected readonly reasonBarClass = productionVarianceReasonBarClass;
  protected readonly trendBarHeight = productionVarianceTrendBarHeight;
  protected readonly percentBadgeClass = productionVariancePercentBadgeClass;
  protected readonly percentArrow = productionVariancePercentArrow;
  protected readonly varianceClass = productionCostVarianceClass;
  protected readonly insightKey = productionVarianceInsightKey;

  private readonly costFormatCtx = computed(() => ({
    lang: this.i18n.lang(),
    currencyCode: this.currencyFormat.defaultCurrencyCode(),
    fractionDigits: this.displayFormat.numberDecimalPlaces(),
  }));

  protected formatCostAmount(value: number): string {
    return formatProductionCostAmount(value, this.costFormatCtx());
  }

  protected formatCostVariance(value: number): string {
    return formatProductionCostVarianceAmount(value, this.costFormatCtx());
  }

  constructor() {
    effect(() => {
      if (!this.hasViewPermission()) {
        toastPermissionWarning(this.toast, this.i18n.translate('manufacturingVarianceReport.noPermission'), 'variance-report-perm-0');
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

  protected periodLabel(preset: ProductionVariancePeriodPreset): string {
    return this.i18n.translate(`manufacturingVarianceReport.period${preset}`);
  }

  protected setPeriod(preset: ProductionVariancePeriodPreset): void {
    if (this.activePeriod() === preset) {
      return;
    }
    this.activePeriod.set(preset);
    this.pageIndex.set(0);
    this.load();
  }

  protected onProductSearchInput(value: string): void {
    this.productSearchInput.set(value);
    if (this.searchDebounceId) {
      clearTimeout(this.searchDebounceId);
    }
    this.searchDebounceId = setTimeout(() => {
      this.pageIndex.set(0);
      this.load();
    }, 350);
  }

  protected onTableSearchInput(value: string): void {
    this.tableSearchInput.set(value);
  }

  protected setStatusGroup(value: ProductionVarianceStatusGroupValue): void {
    if (this.statusGroupFilter() === value) {
      return;
    }
    this.statusGroupFilter.set(value);
    this.pageIndex.set(0);
    this.load();
  }

  protected refresh(): void {
    this.load();
  }

  protected printReport(): void {
    globalThis.print?.();
  }

  protected exportReport(): void {
    const data = this.dashboard();
    if (!data || !this.hasExportPermission()) {
      return;
    }

    const headers = [
      this.i18n.translate('manufacturingVarianceReport.exportColOrder'),
      this.i18n.translate('manufacturingVarianceReport.exportColProduct'),
      this.i18n.translate('manufacturingVarianceReport.exportColPlanned'),
      this.i18n.translate('manufacturingVarianceReport.exportColActual'),
      this.i18n.translate('manufacturingVarianceReport.exportColVariance'),
      this.i18n.translate('manufacturingVarianceReport.exportColVariancePercent'),
    ];

    const csv = productionVarianceExportCsv(data.items.items, this.i18n, headers);
    productionVarianceDownloadCsv(
      `production-variance-${new Date().toISOString().slice(0, 10)}.csv`,
      csv,
    );
  }

  protected goToPage(page: number): void {
    const totalPages = this.dashboard()?.items.totalPages ?? 0;
    if (page < 1 || page > totalPages || page === this.pageIndex() + 1) {
      return;
    }
    this.pageIndex.set(page - 1);
    this.load();
  }

  protected summaryVarianceHint(): string {
    const variance = this.dashboard()?.summary.netVariance ?? 0;
    if (variance > 0) {
      return this.i18n.translate('manufacturingVarianceReport.kpiNetVarianceHintOver');
    }
    if (variance < 0) {
      return this.i18n.translate('manufacturingVarianceReport.kpiNetVarianceHintUnder');
    }
    return this.i18n.translate('manufacturingVarianceReport.kpiNetVarianceHintNeutral');
  }

  protected actualOverPlanHint(): string {
    const summary = this.dashboard()?.summary;
    if (!summary || summary.totalPlanned <= 0) {
      return '';
    }
    const percent = ((summary.totalActual - summary.totalPlanned) / summary.totalPlanned) * 100;
    const formatted = Math.abs(percent).toFixed(1);
    if (percent > 0) {
      return this.i18n.translate('manufacturingVarianceReport.kpiActualHintOver', { percent: formatted });
    }
    if (percent < 0) {
      return this.i18n.translate('manufacturingVarianceReport.kpiActualHintUnder', { percent: formatted });
    }
    return this.i18n.translate('manufacturingVarianceReport.kpiActualHintNeutral');
  }

  private load(): void {
    if (!this.hasViewPermission()) {
      this.loading.set(false);
      return;
    }

    const branchId = this.tokenStore.getBranchPublicId();
    if (!branchId) {
      this.loading.set(false);
      this.error.set(this.i18n.translate('manufacturingVarianceReport.noBranch'));
      return;
    }

    const range = productionVariancePeriodRange(this.activePeriod());

    this.loading.set(true);
    this.api
      .getProductionVarianceReport({
        branchPublicId: branchId,
        fromDate: range.fromDate,
        toDate: range.toDate,
        statusGroup: this.statusGroupFilter(),
        search: this.productSearchInput().trim() || null,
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
      return this.i18n.translate('manufacturingVarianceReport.errorForbidden');
    }
    return this.i18n.translate('manufacturingVarianceReport.loadError');
  }
}
