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
import { catchError, finalize, forkJoin, of } from 'rxjs';
import { AccountingReportsService } from '../../../core/accounting/accounting-reports.service';
import { CostCentersService } from '../../../core/accounting/cost-centers.service';
import { JOURNAL_ENTRY_PERMISSIONS } from '../../../core/accounting/journal-entry-permissions';
import { REPORT_PERMISSIONS } from '../../../core/accounting/report-permissions';
import { buildAccountingReportDocument } from '../../../core/print-export/mappers/accounting-report.mapper';
import { PrintExportToolbarComponent } from '../../../core/print-export/components/print-export-toolbar/print-export-toolbar.component';
import type { PrintDocumentRequest } from '../../../core/print-export/models/print-document.model';
import { BaseReportComponent } from '../../../core/reporting/base-report.component';
import { AuthService } from '../../../core/auth/auth.service';
import { TokenStore } from '../../../core/auth/token-store.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import type { BalanceSheetDto, IncomeStatementDto, QuarterlyFinancialSummaryReportDto } from '../../../core/models/accounting-report.model';
import type { CostCenterLookupDto } from '../../../core/models/cost-center.model';
import { accountingReportsAppPath } from '../accounting-reports.routes';
import {
  currentYearDateRange,
  previousYearDateRange,
} from '../report-date.util';
import { formatReportError } from '../report-errors.util';
import { ReportCurrencyService } from '../report-currency.service';
import { ReportFilterStateService } from '../report-filter-state.service';
import { AppDateInputComponent } from '../../../core/forms/inputs/app-date-input.component';
import { normalizeFilterDateRange } from '../../../core/ui/management-summary.util';

@Component({
  selector: 'app-financial-statements-report',
  imports: [DecimalPipe, FormsModule, RouterLink, TranslatePipe, PrintExportToolbarComponent, AppDateInputComponent],
  templateUrl: './financial-statements-report.component.html',
  styleUrls: ['../rep-shared.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FinancialStatementsReportComponent extends BaseReportComponent {
  protected readonly error = createToastErrorSignal();
  protected readonly toast = inject(ToastService);
  private readonly auth = inject(AuthService);
  private readonly tokenStore = inject(TokenStore);
  private readonly reportsApi = inject(AccountingReportsService);
  private readonly costCentersApi = inject(CostCentersService);
  private readonly filterState = inject(ReportFilterStateService);
  private readonly reportCurrency = inject(ReportCurrencyService);
  private readonly destroyRef = inject(DestroyRef);

  protected override readonly resourceCode = 'reports.view';

  protected override get reportFileName(): string {
    return `financial-statements-${this.filterTo()}`;
  }

  protected readonly hubPath = accountingReportsAppPath();

  protected readonly loading = signal(false);
  protected readonly income = signal<IncomeStatementDto | null>(null);
  protected readonly balance = signal<BalanceSheetDto | null>(null);
  protected readonly prevIncome = signal<IncomeStatementDto | null>(null);
  protected readonly prevBalance = signal<BalanceSheetDto | null>(null);
  protected readonly costCenters = signal<CostCenterLookupDto[]>([]);
  protected readonly quarterly = signal<QuarterlyFinancialSummaryReportDto | null>(null);

  protected readonly filterFrom = signal(currentYearDateRange().from);
  protected readonly filterTo = signal(currentYearDateRange().to);
  protected readonly filterCostCenterId = signal('');
  protected readonly compareMode = signal<'none' | 'prevYear'>('prevYear');

  protected readonly netIncome = computed(() => this.income()?.netIncome ?? 0);
  protected readonly netIncomeDelta = computed(() => {
    const cur = this.income()?.netIncome;
    const prev = this.prevIncome()?.netIncome;
    if (cur === undefined || prev === undefined || prev === 0) {
      return null;
    }
    return ((cur - prev) / Math.abs(prev)) * 100;
  });

  constructor() {
    effect(() => {
      if (!this.hasViewPermission()) {
        toastPermissionWarning(this.toast, this.i18n.translate('reportsHub.noPermission'), 'financial-statements-report-perm-0');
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
              next: () => this.initAndLoad(),
              error: () => this.initAndLoad(),
            }),
          error: () => this.initAndLoad(),
        });
      this.costCentersApi
        .lookup()
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe({ next: (items) => this.costCenters.set(items), error: () => this.costCenters.set([]) });
    });
  }

  protected hasViewPermission(): boolean {
    return (
      this.auth.hasPermission(REPORT_PERMISSIONS.view) ||
      this.auth.hasPermission(JOURNAL_ENTRY_PERMISSIONS.view)
    );
  }

  protected effectiveBranchId(): string {
    return this.tokenStore.getBranchPublicId() ?? '';
  }

  protected formatMoney(n: number): string {
    return this.reportCurrency.formatAmount(n, this.lang());
  }

  protected onFilterFromChange(value: string): void {
    const next = normalizeFilterDateRange(value, this.filterTo());
    this.filterFrom.set(next.from);
    this.filterTo.set(next.to);
  }

  protected onFilterToChange(value: string): void {
    this.filterTo.set(value);
  }

  protected defaultCurrencyLabel(): string {
    return this.i18n.translate('reportsCommon.defaultCurrency', {
      currency: this.reportCurrency.defaultCurrencyLabel(this.lang()),
    });
  }

  protected lineName(ar: string, en: string): string {
    return this.lang() === 'ar' ? ar || en : en || ar;
  }

  protected costCenterLabel(cc: CostCenterLookupDto): string {
    const name = this.lang() === 'ar' ? cc.nameAr : cc.nameEn;
    return `${cc.code} — ${name}`;
  }

  protected incomePercent(amount: number): number {
    const rev = this.income()?.totalRevenue ?? 0;
    if (!rev) {
      return 0;
    }
    return (amount / rev) * 100;
  }

  protected prevBalanceFor(accountPublicId: string): number | null {
    const line = this.prevBalance()?.lines.find((l) => l.accountPublicId === accountPublicId);
    return line?.balance ?? null;
  }

  protected quarterlyBarHeight(value: number, quarters: QuarterlyFinancialSummaryReportDto['quarters']): number {
    const max = Math.max(...quarters.map((q) => Math.abs(q.netIncome)), 1);
    return Math.max(8, (Math.abs(value) / max) * 100);
  }

  protected reportYear(): number {
    const to = this.filterTo();
    return to ? new Date(to).getFullYear() : new Date().getFullYear();
  }

  protected load(): void {
    const branchId = this.effectiveBranchId();
    if (!branchId || !this.hasViewPermission()) {
      return;
    }
    const from = this.filterFrom();
    const to = this.filterTo();
    const costCenterPublicId = this.filterCostCenterId().trim() || null;
    this.filterState.write({
      branchPublicId: branchId,
      from,
      to,
      costCenterPublicId: costCenterPublicId ?? '',
    });
    this.filterState.recordLastReport(
      'financial-statements',
      'القوائم المالية الختامية',
      'Financial statements',
    );
    this.loading.set(true);
    const prev = this.compareMode() === 'prevYear' ? previousYearDateRange(from, to) : null;
    const year = this.reportYear();
    forkJoin({
      income: this.reportsApi.getIncomeStatement(branchId, from, to, costCenterPublicId).pipe(catchError(() => of(null))),
      balance: this.reportsApi.getBalanceSheet(branchId, to, costCenterPublicId).pipe(catchError(() => of(null))),
      prevIncome: prev
        ? this.reportsApi
            .getIncomeStatement(branchId, prev.from, prev.to, costCenterPublicId)
            .pipe(catchError(() => of(null)))
        : of(null),
      prevBalance: prev
        ? this.reportsApi.getBalanceSheet(branchId, prev.to, costCenterPublicId).pipe(catchError(() => of(null)))
        : of(null),
      quarterly: this.reportsApi
        .getQuarterlyFinancialSummary(branchId, year, costCenterPublicId)
        .pipe(catchError(() => of(null))),
    })
      .pipe(
        finalize(() => this.loading.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: ({ income, balance, prevIncome, prevBalance, quarterly }) => {
          this.income.set(income);
          this.balance.set(balance);
          this.prevIncome.set(prevIncome);
          this.prevBalance.set(prevBalance);
          this.quarterly.set(quarterly);
        },
        error: (err) => this.error.set(formatReportError(this.i18n, err)),
      });
  }

  protected override printReport(): void {
    if (!this.income()) {
      return;
    }
    super.printReport();
  }

  protected override exportPdf(): void {
    if (!this.income()) {
      return;
    }
    super.exportPdf();
  }

  protected override exportExcel(): void {
    if (!this.income()) {
      return;
    }
    super.exportExcel();
  }

  protected override exportCsv(): void {
    if (!this.income()) {
      return;
    }
    super.exportCsv();
  }

  protected override buildPrintDocument(): PrintDocumentRequest {
    const inc = this.income()!;
    return buildAccountingReportDocument({
      title: this.i18n.translate('financialStatements.pageTitle'),
      subtitle: `${this.filterFrom()} — ${this.filterTo()}`,
      columns: [
        { header: this.i18n.translate('financialStatements.colItem') },
        { header: this.i18n.translate('financialStatements.colAmount'), align: 'end' },
      ],
      rows: inc.lines.map((l) => [
        this.lineName(l.accountNameAr, l.accountNameEn),
        this.formatMoney(l.netAmount),
      ]),
      footerRow: [
        this.i18n.translate('financialStatements.netIncome'),
        this.formatMoney(inc.netIncome),
      ],
      locale: this.lang() as 'ar' | 'en',
      fileName: this.reportFileName,
    });
  }

  private initAndLoad(): void {
    const saved = this.filterState.read();
    if (saved) {
      this.filterFrom.set(saved.from);
      this.filterTo.set(saved.to);
      this.filterCostCenterId.set(saved.costCenterPublicId ?? '');
    }
    if (this.hasViewPermission() && this.effectiveBranchId()) {
      this.load();
    }
  }
}
