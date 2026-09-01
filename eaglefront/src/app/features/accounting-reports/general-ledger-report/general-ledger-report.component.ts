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
import { catchError, finalize, of } from 'rxjs';
import { AccountsService } from '../../../core/accounting/accounts.service';
import { AccountingReportsService } from '../../../core/accounting/accounting-reports.service';
import { CostCentersService } from '../../../core/accounting/cost-centers.service';
import { JOURNAL_ENTRY_PERMISSIONS } from '../../../core/accounting/journal-entry-permissions';
import { REPORT_PERMISSIONS } from '../../../core/accounting/report-permissions';
import { buildAccountingReportDocument } from '../../../core/print-export/mappers/accounting-report.mapper';
import { PrintExportToolbarComponent } from '../../../core/print-export/components/print-export-toolbar/print-export-toolbar.component';
import type { PrintDocumentRequest } from '../../../core/print-export/models/print-document.model';
import { BaseReportComponent } from '../../../core/reporting/base-report.component';
import { BranchLookupService } from '../../../core/branches/branch-lookup.service';
import { AuthService } from '../../../core/auth/auth.service';
import { TokenStore } from '../../../core/auth/token-store.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import type { AccountLookupDto } from '../../../core/models/account.model';
import type { BranchLookupItem } from '../../../core/models/branch-lookup.model';
import type { CostCenterLookupDto } from '../../../core/models/cost-center.model';
import { accountLookupLabel } from '../../accounts/account-tree.util';
import { branchLookupLabel } from '../../journal-entries/journal-entry.utils';
import { accountingReportsAppPath } from '../accounting-reports.routes';
import { currentYearDateRange } from '../report-date.util';
import { formatReportError } from '../report-errors.util';
import { ReportCurrencyService } from '../report-currency.service';
import { ReportFilterStateService } from '../report-filter-state.service';
import { AppDateInputComponent } from '../../../core/forms/inputs/app-date-input.component';
import { normalizeFilterDateRange } from '../../../core/ui/management-summary.util';
import {
  buildLedgerWithBalance,
  ledgerTotals,
  type LedgerTableRow,
} from '../report-ledger.util';

const PAGE_SIZE = 10;

@Component({
  selector: 'app-general-ledger-report',
  imports: [FormsModule, RouterLink, TranslatePipe, PrintExportToolbarComponent, AppDateInputComponent],
  templateUrl: './general-ledger-report.component.html',
  styleUrls: ['../rep-shared.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GeneralLedgerReportComponent extends BaseReportComponent {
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
    return `general-ledger-${this.filterTo()}`;
  }

  protected readonly hubPath = accountingReportsAppPath();
  protected readonly pageSize = PAGE_SIZE;

  protected readonly loading = signal(false);
  protected readonly branches = signal<BranchLookupItem[]>([]);
  protected readonly costCenters = signal<CostCenterLookupDto[]>([]);
  protected readonly accounts = signal<AccountLookupDto[]>([]);
  protected readonly allRows = signal<LedgerTableRow[]>([]);
  protected readonly pageIndex = signal(0);

  protected readonly filterBranchId = signal('');
  protected readonly filterFrom = signal(currentYearDateRange().from);
  protected readonly filterTo = signal(currentYearDateRange().to);
  protected readonly filterAccountId = signal('');
  protected readonly filterCostCenterId = signal('');

  protected readonly totals = computed(() => ledgerTotals(this.allRows().map((r) => r)));
  protected readonly pageSlice = computed(() => {
    const rows = this.allRows();
    const idx = this.pageIndex();
    const start = idx * PAGE_SIZE;
    return rows.slice(start, start + PAGE_SIZE);
  });
  protected readonly totalPages = computed(() =>
    Math.max(1, Math.ceil(this.allRows().length / PAGE_SIZE)),
  );
  protected readonly paginationLabel = computed(() => {
    const total = this.allRows().length;
    if (!total) {
      return this.i18n.translate('generalLedgerReport.selectAccount');
    }
    const idx = this.pageIndex();
    const from = idx * PAGE_SIZE + 1;
    const to = Math.min(total, (idx + 1) * PAGE_SIZE);
    return this.i18n
      .translate('generalLedgerReport.pagination')
      .replace('{from}', String(from))
      .replace('{to}', String(to))
      .replace('{total}', String(total));
  });

  constructor() {
    effect(() => {
      if (!this.hasViewPermission()) {
        toastPermissionWarning(this.toast, this.i18n.translate('reportsHub.noPermission'), 'general-ledger-report-perm-0');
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
              next: () => this.init(),
              error: () => this.init(),
            }),
          error: () => this.init(),
        });
      this.branchLookupApi
        .getLookup()
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe({ next: (b) => this.branches.set(b), error: () => this.branches.set([]) });
      this.accountsApi
        .lookup(true, false)
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe({ next: (a) => this.accounts.set(a), error: () => this.accounts.set([]) });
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

  protected accountLabel(a: AccountLookupDto): string {
    return accountLookupLabel(a, this.lang());
  }

  protected readonly ledgerCurrencyCode = computed(() => {
    const id = this.filterAccountId().trim();
    return id ? this.reportCurrency.currencyForChartAccount(id) : this.reportCurrency.defaultCurrencyCode();
  });

  protected formatMoney(n: number): string {
    return this.reportCurrency.formatAmount(n, this.lang(), this.ledgerCurrencyCode());
  }

  protected onFilterFromChange(value: string): void {
    const next = normalizeFilterDateRange(value, this.filterTo());
    this.filterFrom.set(next.from);
    this.filterTo.set(next.to);
  }

  protected onFilterToChange(value: string): void {
    this.filterTo.set(value);
  }

  protected currencyContextLabel(): string {
    const code = this.ledgerCurrencyCode();
    const key = this.filterAccountId().trim()
      ? 'reportsCommon.accountCurrency'
      : 'reportsCommon.defaultCurrency';
    return this.i18n.translate(key, {
      currency: this.reportCurrency.currencyLabel(code, this.lang()),
    });
  }

  protected formatDate(iso: string): string {
    return iso.slice(0, 10);
  }

  protected load(): void {
    const branchId = this.effectiveBranchId();
    const accountId = this.filterAccountId().trim();
    if (!branchId || !accountId || !this.hasViewPermission()) {
      return;
    }
    const costCenterPublicId = this.filterCostCenterId().trim() || null;
    this.filterState.write({
      branchPublicId: this.filterBranchId(),
      from: this.filterFrom(),
      to: this.filterTo(),
      costCenterPublicId: costCenterPublicId ?? '',
    });
    this.filterState.recordLastReport('general-ledger', 'دفتر الأستاذ العام', 'General ledger');
    this.loading.set(true);
    this.reportsApi
      .getGeneralLedger(branchId, this.filterFrom(), this.filterTo(), accountId, costCenterPublicId)
      .pipe(
        finalize(() => this.loading.set(false)),
        catchError((err) => {
          this.error.set(formatReportError(this.i18n, err));
          return of([]);
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (rows) => {
          const built = buildLedgerWithBalance(rows, null);
          this.allRows.set(built);
          this.pageIndex.set(0);
        },
      });
  }

  protected clearFilters(): void {
    const range = currentYearDateRange();
    this.filterFrom.set(range.from);
    this.filterTo.set(range.to);
    this.filterAccountId.set('');
    this.allRows.set([]);
  }

  protected setPage(page: number): void {
    const max = this.totalPages();
    this.pageIndex.set(Math.min(Math.max(1, page), max) - 1);
  }

  protected override buildPrintDocument(): PrintDocumentRequest {
    const rows = this.allRows();
    const t = this.totals();
    return buildAccountingReportDocument({
      title: this.i18n.translate('generalLedgerReport.pageTitle'),
      subtitle: `${this.filterFrom()} — ${this.filterTo()}`,
      totals: rows.length
        ? [
            {
              label: this.i18n.translate('generalLedgerReport.opening'),
              value: this.formatMoney(t.opening),
            },
            {
              label: this.i18n.translate('generalLedgerReport.totalDebit'),
              value: this.formatMoney(t.totalDebit),
            },
            {
              label: this.i18n.translate('generalLedgerReport.totalCredit'),
              value: this.formatMoney(t.totalCredit),
            },
            {
              label: this.i18n.translate('generalLedgerReport.currentBalance'),
              value: this.formatMoney(t.closing),
              emphasize: true,
            },
          ]
        : undefined,
      columns: [
        { header: this.i18n.translate('generalLedgerReport.colDate') },
        { header: this.i18n.translate('generalLedgerReport.colDoc') },
        { header: this.i18n.translate('generalLedgerReport.colDebit'), align: 'end' },
        { header: this.i18n.translate('generalLedgerReport.colCredit'), align: 'end' },
        { header: this.i18n.translate('generalLedgerReport.colBalance'), align: 'end' },
      ],
      rows: rows.map((r) => [
        this.formatDate(r.entryDate),
        r.documentNo,
        this.formatMoney(r.debit),
        this.formatMoney(r.credit),
        this.formatMoney(r.runningBalance),
      ]),
      footerRow: rows.length
        ? [
            '',
            this.i18n.translate('generalLedgerReport.footerTotals'),
            this.formatMoney(t.totalDebit),
            this.formatMoney(t.totalCredit),
            this.formatMoney(t.closing),
          ]
        : undefined,
      locale: this.lang() as 'ar' | 'en',
      fileName: this.reportFileName,
    });
  }

  protected maxDebitCredit(): number {
    const rows = this.allRows();
    return Math.max(1, ...rows.map((r) => Math.max(r.debit, r.credit)));
  }

  private init(): void {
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
  }
}
