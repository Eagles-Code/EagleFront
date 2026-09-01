import { I18nService } from '../../../core/i18n/i18n.service';
import { toastPermissionWarning } from '../../../core/ui/toast-feedback.util';
import { ToastService } from '../../../core/ui/toast.service';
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
import { AccountsService } from '../../../core/accounting/accounts.service';
import { AccountingReportsService } from '../../../core/accounting/accounting-reports.service';
import { CostCentersService } from '../../../core/accounting/cost-centers.service';
import { JOURNAL_ENTRY_PERMISSIONS } from '../../../core/accounting/journal-entry-permissions';
import { REPORT_PERMISSIONS } from '../../../core/accounting/report-permissions';
import { buildAccountingReportDocument } from '../../../core/print-export/mappers/accounting-report.mapper';
import { PrintExportToolbarComponent } from '../../../core/print-export/components/print-export-toolbar/print-export-toolbar.component';
import type { PrintDocumentRequest } from '../../../core/print-export/models/print-document.model';
import { BaseReportComponent } from '../../../core/reporting/base-report.component';
import { ReportHeaderComponent } from '../../../core/reporting/report-header.component';
import { ReportFilterSectionComponent } from '../../../core/reporting/report-filter-section.component';
import { ReportSummaryComponent } from '../../../core/reporting/report-summary.component';
import { BranchLookupService } from '../../../core/branches/branch-lookup.service';
import { AuthService } from '../../../core/auth/auth.service';
import { TokenStore } from '../../../core/auth/token-store.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import type { BranchLookupItem } from '../../../core/models/branch-lookup.model';
import type { CostCenterLookupDto } from '../../../core/models/cost-center.model';
import { branchLookupLabel } from '../../journal-entries/journal-entry.utils';
import { accountingReportsAppPath } from '../accounting-reports.routes';
import { currentYearDateRange } from '../report-date.util';
import { formatReportError } from '../report-errors.util';
import { ReportCurrencyService } from '../report-currency.service';
import { ReportFilterStateService } from '../report-filter-state.service';
import { AppDateInputComponent } from '../../../core/forms/inputs/app-date-input.component';
import { normalizeFilterDateRange } from '../../../core/ui/management-summary.util';
import {
  buildFlatTrialBalanceRows,
  buildHierarchicalTrialBalanceRows,
  trialBalanceGrandTotals,
  type TrialBalanceDisplayRow,
} from '../trial-balance-tree.util';

@Component({
  selector: 'app-trial-balance-report',
  imports: [
    FormsModule,
    RouterLink,
    TranslatePipe,
    PrintExportToolbarComponent,
    ReportHeaderComponent,
    ReportFilterSectionComponent,
    ReportSummaryComponent,
    AppDateInputComponent,
  ],
  templateUrl: './trial-balance-report.component.html',
  styleUrls: ['../rep-shared.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TrialBalanceReportComponent extends BaseReportComponent {
  protected readonly error = createToastErrorSignal();
  protected readonly toast = inject(ToastService);
  private readonly auth = inject(AuthService);
  private readonly tokenStore = inject(TokenStore);
  private readonly reportsApi = inject(AccountingReportsService);
  private readonly accountsApi = inject(AccountsService);
  private readonly branchLookupApi = inject(BranchLookupService);
  private readonly costCentersApi = inject(CostCentersService);
  private readonly filterState = inject(ReportFilterStateService);
  private readonly reportCurrency = inject(ReportCurrencyService);
  private readonly destroyRef = inject(DestroyRef);

  protected override readonly resourceCode = 'reports.view';

  protected override get reportFileName(): string {
    return `trial-balance-${this.filterTo()}`;
  }

  protected readonly hubPath = accountingReportsAppPath();

  protected readonly loading = signal(false);
  protected readonly branches = signal<BranchLookupItem[]>([]);
  protected readonly costCenters = signal<CostCenterLookupDto[]>([]);
  protected readonly displayRows = signal<TrialBalanceDisplayRow[]>([]);
  protected readonly totalAssets = signal<number | null>(null);
  protected readonly totalLiabilities = signal<number | null>(null);

  protected readonly filterBranchId = signal('');
  protected readonly filterFrom = signal(currentYearDateRange().from);
  protected readonly filterTo = signal(currentYearDateRange().to);
  protected readonly filterCostCenterId = signal('');
  protected readonly hierarchical = signal(true);
  protected readonly showZero = signal(true);

  protected readonly grandTotals = computed(() => trialBalanceGrandTotals(this.displayRows()));
  protected readonly isBalanced = computed(() => {
    const g = this.grandTotals();
    return Math.abs(g.totalDebit - g.totalCredit) < 0.01;
  });

  constructor() {
    effect(() => {
      if (!this.hasViewPermission()) {
        toastPermissionWarning(this.toast, this.i18n.translate('reportsHub.noPermission'), 'trial-balance-report-perm-0');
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
      this.branchLookupApi
        .getLookup()
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe({ next: (b) => this.branches.set(b), error: () => this.branches.set([]) });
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
    return this.filterBranchId().trim() || (this.tokenStore.getBranchPublicId() ?? '');
  }

  protected branchLabel(id: string): string {
    const b = this.branches().find((x) => x.publicId === id);
    return b ? branchLookupLabel(b, this.lang()) : id;
  }

  protected costCenterLabel(cc: CostCenterLookupDto): string {
    const name = this.lang() === 'ar' ? cc.nameAr : cc.nameEn;
    return `${cc.code} — ${name}`;
  }

  protected formatMoney(n: number, currencyCode?: string | null): string {
    return this.reportCurrency.formatAmount(n, this.lang(), currencyCode);
  }

  protected onFilterFromChange(value: string): void {
    const next = normalizeFilterDateRange(value, this.filterTo());
    this.filterFrom.set(next.from);
    this.filterTo.set(next.to);
  }

  protected onFilterToChange(value: string): void {
    this.filterTo.set(value);
  }

  protected currencyNoteLabel(): string {
    return this.i18n.translate('trialBalanceReport.currencyNote', {
      currency: this.reportCurrency.defaultCurrencyLabel(this.lang()),
    });
  }

  protected rowCurrencyLabel(code: string | null): string {
    if (!code) {
      return '—';
    }
    return this.reportCurrency.currencyLabel(code, this.lang());
  }

  protected indentClass(depth: number): string {
    if (depth <= 0) {
      return '';
    }
    return `rep-indent-${Math.min(depth, 4)}`;
  }

  protected load(): void {
    const branchId = this.effectiveBranchId();
    if (!branchId || !this.hasViewPermission()) {
      return;
    }
    const asOf = this.filterTo();
    const costCenterPublicId = this.filterCostCenterId().trim() || null;
    this.filterState.write({
      branchPublicId: this.filterBranchId(),
      from: this.filterFrom(),
      to: asOf,
      costCenterPublicId: costCenterPublicId ?? '',
    });
    this.filterState.recordLastReport(
      'trial-balance',
      'ميزان المراجعة',
      'Trial balance',
    );
    this.loading.set(true);
    forkJoin({
      chart: this.accountsApi.getChart(true).pipe(catchError(() => of([]))),
      trial: this.reportsApi.getTrialBalance(branchId, asOf, costCenterPublicId).pipe(catchError(() => of([]))),
      sheet: this.reportsApi.getBalanceSheet(branchId, asOf, costCenterPublicId).pipe(catchError(() => of(null))),
    })
      .pipe(
        finalize(() => this.loading.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: ({ chart, trial, sheet }) => {
          this.reportCurrency.setChart(chart);
          const fallback = this.reportCurrency.defaultCurrencyCode();
          const lookup = this.reportCurrency.currencyLookupMap();
          const chartById = this.reportCurrency.chartAccountsMap();
          const rows = this.hierarchical()
            ? buildHierarchicalTrialBalanceRows(
                chart,
                trial,
                this.lang(),
                this.showZero(),
                lookup,
                fallback,
              )
            : buildFlatTrialBalanceRows(trial, chartById, this.lang(), this.showZero(), lookup, fallback);
          this.displayRows.set(rows);
          this.totalAssets.set(sheet?.totalAssets ?? null);
          this.totalLiabilities.set(sheet?.totalLiabilities ?? null);
        },
        error: (err) => this.error.set(formatReportError(this.i18n, err)),
      });
  }

  protected printFilters() {
    return [
      {
        label: this.i18n.translate('trialBalanceReport.branch'),
        value: this.branchLabel(this.effectiveBranchId()),
      },
      {
        label: this.i18n.translate('trialBalanceReport.from'),
        value: this.filterFrom(),
      },
      {
        label: this.i18n.translate('trialBalanceReport.to'),
        value: this.filterTo(),
      },
    ];
  }

  protected summaryCards() {
    const g = this.grandTotals();
    return [
      {
        label: this.i18n.translate('trialBalanceReport.cardBalanced'),
        value: this.isBalanced()
          ? this.i18n.translate('trialBalanceReport.balanced')
          : this.i18n.translate('trialBalanceReport.unbalanced'),
      },
      {
        label: this.i18n.translate('trialBalanceReport.colDebit'),
        value: this.formatMoney(g.totalDebit),
      },
      {
        label: this.i18n.translate('trialBalanceReport.colCredit'),
        value: this.formatMoney(g.totalCredit),
      },
    ];
  }

  protected override buildPrintDocument(): PrintDocumentRequest {
    const rows = this.displayRows();
    const g = this.grandTotals();
    return buildAccountingReportDocument({
      title: this.i18n.translate('trialBalanceReport.pageTitle'),
      subtitle: `${this.filterFrom()} — ${this.filterTo()}`,
      filters: this.printFilters(),
      summaryCards: this.summaryCards(),
      columns: [
        { header: this.i18n.translate('trialBalanceReport.colCode') },
        { header: this.i18n.translate('trialBalanceReport.colName') },
        { header: this.i18n.translate('trialBalanceReport.colCurrency') },
        { header: this.i18n.translate('trialBalanceReport.colDebit'), align: 'end' },
        { header: this.i18n.translate('trialBalanceReport.colCredit'), align: 'end' },
        { header: this.i18n.translate('trialBalanceReport.colNet'), align: 'end' },
      ],
      rows: rows.map((r) => [
        r.code,
        r.name,
        this.rowCurrencyLabel(r.currencyCode),
        this.formatMoney(r.totalDebit, r.currencyCode),
        this.formatMoney(r.totalCredit, r.currencyCode),
        this.formatMoney(r.netBalance, r.currencyCode),
      ]),
      footerRow: [
        '',
        this.i18n.translate('trialBalanceReport.grandTotal'),
        '',
        this.formatMoney(g.totalDebit),
        this.formatMoney(g.totalCredit),
        '',
      ],
      locale: this.lang() as 'ar' | 'en',
      fileName: this.reportFileName,
    });
  }

  private initAndLoad(): void {
    const saved = this.filterState.read();
    const branch = this.tokenStore.getBranchPublicId() ?? '';
    if (saved) {
      this.filterBranchId.set(saved.branchPublicId || branch);
      this.filterFrom.set(saved.from);
      this.filterTo.set(saved.to);
      this.filterCostCenterId.set(saved.costCenterPublicId ?? '');
    } else {
      this.filterBranchId.set(branch);
    }
    if (this.hasViewPermission() && this.effectiveBranchId()) {
      this.load();
    }
  }
}
