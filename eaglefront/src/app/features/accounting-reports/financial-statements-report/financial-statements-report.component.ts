import { DecimalPipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  afterNextRender,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { catchError, finalize, forkJoin, of } from 'rxjs';
import { AccountingReportsService } from '../../../core/accounting/accounting-reports.service';
import { JOURNAL_ENTRY_PERMISSIONS } from '../../../core/accounting/journal-entry-permissions';
import { REPORT_PERMISSIONS } from '../../../core/accounting/report-permissions';
import { buildAccountingReportDocument } from '../../../core/print-export/mappers/accounting-report.mapper';
import { PrintExportToolbarComponent } from '../../../core/print-export/components/print-export-toolbar/print-export-toolbar.component';
import type { PrintDocumentRequest } from '../../../core/print-export/models/print-document.model';
import { PrintExportFacade } from '../../../core/print-export/services/print-export-facade.service';
import { AuthService } from '../../../core/auth/auth.service';
import { TokenStore } from '../../../core/auth/token-store.service';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import type { BalanceSheetDto, IncomeStatementDto } from '../../../core/models/accounting-report.model';
import { accountingReportsAppPath } from '../accounting-reports.routes';
import {
  currentYearDateRange,
  previousYearDateRange,
} from '../report-date.util';
import { formatReportError } from '../report-errors.util';
import { ReportCurrencyService } from '../report-currency.service';
import { ReportFilterStateService } from '../report-filter-state.service';

@Component({
  selector: 'app-financial-statements-report',
  imports: [DecimalPipe, FormsModule, RouterLink, TranslatePipe, PrintExportToolbarComponent],
  templateUrl: './financial-statements-report.component.html',
  styleUrls: ['../rep-shared.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FinancialStatementsReportComponent {
  protected readonly i18n = inject(I18nService);
  private readonly auth = inject(AuthService);
  private readonly tokenStore = inject(TokenStore);
  private readonly reportsApi = inject(AccountingReportsService);
  private readonly filterState = inject(ReportFilterStateService);
  private readonly reportCurrency = inject(ReportCurrencyService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly printExport = inject(PrintExportFacade);

  private static readonly REPORT_RESOURCE = 'reports.view';

  protected readonly lang = this.i18n.lang;
  protected readonly hubPath = accountingReportsAppPath();

  protected readonly loading = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly income = signal<IncomeStatementDto | null>(null);
  protected readonly balance = signal<BalanceSheetDto | null>(null);
  protected readonly prevIncome = signal<IncomeStatementDto | null>(null);
  protected readonly prevBalance = signal<BalanceSheetDto | null>(null);

  protected readonly filterFrom = signal(currentYearDateRange().from);
  protected readonly filterTo = signal(currentYearDateRange().to);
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
    afterNextRender(() => {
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

  protected defaultCurrencyLabel(): string {
    return this.i18n.translate('reportsCommon.defaultCurrency', {
      currency: this.reportCurrency.defaultCurrencyLabel(this.lang()),
    });
  }

  protected lineName(ar: string, en: string): string {
    return this.lang() === 'ar' ? ar || en : en || ar;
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

  protected load(): void {
    const branchId = this.effectiveBranchId();
    if (!branchId || !this.hasViewPermission()) {
      return;
    }
    const from = this.filterFrom();
    const to = this.filterTo();
    this.filterState.write({
      branchPublicId: branchId,
      from,
      to,
      costCenterPublicId: '',
    });
    this.filterState.recordLastReport(
      'financial-statements',
      'القوائم المالية الختامية',
      'Financial statements',
    );
    this.loading.set(true);
    this.error.set(null);
    const prev = this.compareMode() === 'prevYear' ? previousYearDateRange(from, to) : null;
    forkJoin({
      income: this.reportsApi.getIncomeStatement(branchId, from, to).pipe(catchError(() => of(null))),
      balance: this.reportsApi.getBalanceSheet(branchId, to).pipe(catchError(() => of(null))),
      prevIncome: prev
        ? this.reportsApi
            .getIncomeStatement(branchId, prev.from, prev.to)
            .pipe(catchError(() => of(null)))
        : of(null),
      prevBalance: prev
        ? this.reportsApi.getBalanceSheet(branchId, prev.to).pipe(catchError(() => of(null)))
        : of(null),
    })
      .pipe(
        finalize(() => this.loading.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: ({ income, balance, prevIncome, prevBalance }) => {
          this.income.set(income);
          this.balance.set(balance);
          this.prevIncome.set(prevIncome);
          this.prevBalance.set(prevBalance);
        },
        error: (err) => this.error.set(formatReportError(this.i18n, err)),
      });
  }

  protected printReport(): void {
    if (!this.income()) {
      return;
    }
    this.printExport.preview(this.buildPrintDocument(), this.printOptions());
  }

  protected exportPdf(): void {
    if (!this.income()) {
      return;
    }
    this.printExport.exportPdf(this.buildPrintDocument(), this.printOptions());
  }

  protected exportExcel(): void {
    if (!this.income()) {
      return;
    }
    this.printExport.exportExcel(this.buildPrintDocument(), this.printOptions());
  }

  protected exportCsv(): void {
    if (!this.income()) {
      return;
    }
    this.printExport.exportCsv(this.buildPrintDocument(), this.printOptions());
  }

  private printOptions() {
    return {
      resourceCode: FinancialStatementsReportComponent.REPORT_RESOURCE,
      fileName: `financial-statements-${this.filterTo()}`,
    };
  }

  private buildPrintDocument(): PrintDocumentRequest {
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
      locale: this.lang(),
      fileName: this.printOptions().fileName,
    });
  }

  private initAndLoad(): void {
    const saved = this.filterState.read();
    if (saved) {
      this.filterFrom.set(saved.from);
      this.filterTo.set(saved.to);
    }
    if (this.hasViewPermission() && this.effectiveBranchId()) {
      this.load();
    }
  }
}
