import { I18nService } from '../../../core/i18n/i18n.service';
import { toastPermissionWarning } from '../../../core/ui/toast-feedback.util';
import { ToastService } from '../../../core/ui/toast.service';
import { DecimalPipe } from '@angular/common';
import { createToastErrorSignal } from '../../../core/ui/transient-message.util';
import { ChangeDetectionStrategy,
  Component,
  DestroyRef,
  afterNextRender,
  computed,
  inject,
  signal, effect } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { catchError, finalize, of } from 'rxjs';
import { AccountingReportsService } from '../../../core/accounting/accounting-reports.service';
import { CostCentersService } from '../../../core/accounting/cost-centers.service';
import { buildEaglePermissionCode } from '../../../core/permissions/permission-catalog';
import { buildAccountingReportDocument } from '../../../core/print-export/mappers/accounting-report.mapper';
import { PrintExportToolbarComponent } from '../../../core/print-export/components/print-export-toolbar/print-export-toolbar.component';
import type { PrintDocumentRequest } from '../../../core/print-export/models/print-document.model';
import { BaseReportComponent } from '../../../core/reporting/base-report.component';
import { AuthService } from '../../../core/auth/auth.service';
import { TokenStore } from '../../../core/auth/token-store.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import type { BudgetSummaryReportDto } from '../../../core/models/accounting-report.model';
import type { CostCenterLookupDto } from '../../../core/models/cost-center.model';
import { accountingReportsAppPath } from '../accounting-reports.routes';
import { formatReportError } from '../report-errors.util';
import { ReportCurrencyService } from '../report-currency.service';
import { AppDateInputComponent } from '../../../core/forms/inputs/app-date-input.component';

@Component({
  selector: 'app-budget-summary-report',
  imports: [DecimalPipe, FormsModule, RouterLink, TranslatePipe, PrintExportToolbarComponent, AppDateInputComponent],
  templateUrl: './budget-summary-report.component.html',
  styleUrls: ['../rep-shared.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BudgetSummaryReportComponent extends BaseReportComponent {
  protected readonly error = createToastErrorSignal();
  protected readonly toast = inject(ToastService);
  private readonly auth = inject(AuthService);
  private readonly tokenStore = inject(TokenStore);
  private readonly reportsApi = inject(AccountingReportsService);
  private readonly costCentersApi = inject(CostCentersService);
  private readonly reportCurrency = inject(ReportCurrencyService);
  private readonly destroyRef = inject(DestroyRef);

  protected override readonly resourceCode = 'accounting.cost-center';

  protected override get reportFileName(): string {
    return `budget-summary-${this.filterAsOf()}`;
  }

  protected readonly hubPath = accountingReportsAppPath();
  protected readonly loading = signal(false);
  protected readonly data = signal<BudgetSummaryReportDto | null>(null);
  protected readonly costCenters = signal<CostCenterLookupDto[]>([]);
  protected readonly filterAsOf = signal(new Date().toISOString().slice(0, 10));
  protected readonly filterCostCenterId = signal('');

  protected readonly overBudgetCount = computed(
    () => this.data()?.items.filter((i) => i.isOverBudget).length ?? 0,
  );

  protected readonly tableTotals = computed(() => {
    const items = this.data()?.items ?? [];
    return items.reduce(
      (acc, row) => ({
        budget: acc.budget + (row.budget ?? 0),
        committed: acc.committed + (row.committed ?? 0),
        actual: acc.actual + (row.actual ?? 0),
        available: acc.available + (row.available ?? 0),
      }),
      { budget: 0, committed: 0, actual: 0, available: 0 },
    );
  });

  constructor() {
    effect(() => {
      if (!this.hasViewPermission()) {
        toastPermissionWarning(this.toast, this.i18n.translate('budgetSummaryReport.noPermission'), 'budget-summary-report-perm-0');
      }
    });

    super();
    afterNextRender(() => {
      this.ensureDefaultTemplate();
      this.auth
        .loadCurrentUser()
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe({
          next: () =>
            this.reportCurrency.ensureContext().subscribe({
              next: () => this.load(),
              error: () => this.load(),
            }),
          error: () => this.load(),
        });
      this.costCentersApi
        .lookup()
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe({ next: (items) => this.costCenters.set(items), error: () => this.costCenters.set([]) });
    });
  }

  protected hasViewPermission(): boolean {
    const code = buildEaglePermissionCode('accounting.cost-center', 'View');
    return this.auth.hasPermission(code) || this.auth.tokenHasPermission(code);
  }

  protected effectiveBranchId(): string {
    return this.tokenStore.getBranchPublicId() ?? '';
  }

  protected formatMoney(n: number | null | undefined): string {
    if (n === null || n === undefined) {
      return '—';
    }
    return this.reportCurrency.formatAmount(n, this.lang());
  }

  protected costCenterName(ar: string | null, en: string | null): string {
    return this.lang() === 'ar' ? ar || en || '—' : en || ar || '—';
  }

  protected load(): void {
    const branchId = this.effectiveBranchId();
    if (!branchId || !this.hasViewPermission()) {
      return;
    }
    this.loading.set(true);
    this.reportsApi
      .getBudgetSummary(branchId, this.filterAsOf(), this.filterCostCenterId().trim() || null)
      .pipe(
        catchError((err) => {
          this.error.set(formatReportError(this.i18n, err));
          return of(null);
        }),
        finalize(() => this.loading.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((result) => this.data.set(result));
  }

  protected override buildPrintDocument(): PrintDocumentRequest {
    const report = this.data()!;
    const totals = this.tableTotals();
    return buildAccountingReportDocument({
      title: this.i18n.translate('budgetSummaryReport.pageTitle'),
      subtitle: report.asOfDate,
      columns: [
        { header: this.i18n.translate('budgetSummaryReport.colCostCenter') },
        { header: this.i18n.translate('budgetSummaryReport.colBudget'), align: 'end' },
        { header: this.i18n.translate('budgetSummaryReport.colCommitted'), align: 'end' },
        { header: this.i18n.translate('budgetSummaryReport.colActual'), align: 'end' },
        { header: this.i18n.translate('budgetSummaryReport.colAvailable'), align: 'end' },
        { header: this.i18n.translate('budgetSummaryReport.colUtilization'), align: 'end' },
      ],
      rows: report.items.map((row) => [
        this.costCenterName(row.costCenterNameAr, row.costCenterNameEn),
        this.formatMoney(row.budget),
        this.formatMoney(row.committed),
        this.formatMoney(row.actual),
        this.formatMoney(row.available),
        row.utilizationPercent !== null ? `${row.utilizationPercent.toFixed(1)}%` : '—',
      ]),
      footerRow: report.items.length
        ? [
            this.i18n.translate('reportsCommon.tableGrandTotal'),
            this.formatMoney(totals.budget),
            this.formatMoney(totals.committed),
            this.formatMoney(totals.actual),
            this.formatMoney(totals.available),
            '',
          ]
        : undefined,
      locale: this.lang() as 'ar' | 'en',
      fileName: this.reportFileName,
    });
  }
}
