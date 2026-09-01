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
import { Router, RouterLink } from '@angular/router';
import { catchError, finalize, of } from 'rxjs';
import { AccountsService } from '../../../core/accounting/accounts.service';
import { AccountingReportsService } from '../../../core/accounting/accounting-reports.service';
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
import type { AccountStatementSummaryReportDto } from '../../../core/models/account.model';
import type { BranchLookupItem } from '../../../core/models/branch-lookup.model';
import {
  type ParentAccountOption,
  buildParentAccountOptions,
} from '../../accounts/account-tree.util';
import { branchLookupLabel } from '../../journal-entries/journal-entry.utils';
import { accountingReportsAppPath } from '../accounting-reports.routes';
import { currentYearDateRange } from '../report-date.util';
import { formatReportError } from '../report-errors.util';
import { ReportCurrencyService } from '../report-currency.service';
import { ReportFilterStateService } from '../report-filter-state.service';
import { AppDateInputComponent } from '../../../core/forms/inputs/app-date-input.component';
import { normalizeFilterDateRange } from '../../../core/ui/management-summary.util';

/** Sentinel value for «all accounts» in the parent-account dropdown. */
export const ALL_PARENT_ACCOUNTS_VALUE = '__all__';

@Component({
  selector: 'app-account-statements-report',
  imports: [FormsModule, RouterLink, TranslatePipe, PrintExportToolbarComponent, AppDateInputComponent],
  templateUrl: './account-statements-report.component.html',
  styleUrls: ['../rep-shared.scss', './account-statements-report.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AccountStatementsReportComponent extends BaseReportComponent {
  protected readonly error = createToastErrorSignal();
  protected readonly toast = inject(ToastService);
  private readonly auth = inject(AuthService);
  private readonly tokenStore = inject(TokenStore);
  private readonly reportsApi = inject(AccountingReportsService);
  private readonly accountsApi = inject(AccountsService);
  private readonly branchLookupApi = inject(BranchLookupService);
  private readonly filterState = inject(ReportFilterStateService);
  private readonly reportCurrency = inject(ReportCurrencyService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  protected override readonly resourceCode = 'reports.view';

  protected override get reportFileName(): string {
    const slug = this.filterParentAccountId() || 'statement';
    return `account-statements-${slug}-${this.filterTo()}`;
  }

  protected readonly hubPath = accountingReportsAppPath();
  protected readonly detailBasePath = accountingReportsAppPath('account-statements');
  protected readonly allParentValue = ALL_PARENT_ACCOUNTS_VALUE;

  protected readonly loading = signal(false);
  protected readonly branches = signal<BranchLookupItem[]>([]);
  protected readonly parentAccounts = signal<ParentAccountOption[]>([]);
  protected readonly report = signal<AccountStatementSummaryReportDto | null>(null);

  protected readonly filterBranchId = signal('');
  protected readonly filterFrom = signal(currentYearDateRange().from);
  protected readonly filterTo = signal(currentYearDateRange().to);
  protected readonly showZero = signal(true);
  protected readonly filterParentAccountId = signal('');

  protected readonly totals = computed(() => this.report()?.totals ?? null);
  protected readonly rows = computed(() => this.report()?.rows ?? []);
  protected readonly selectedParentLabel = computed(() => {
    const id = this.filterParentAccountId();
    if (!id) {
      return null;
    }
    if (id === ALL_PARENT_ACCOUNTS_VALUE) {
      return this.i18n.translate('accountStatements.tabAll');
    }
    const opt = this.parentAccounts().find((p) => p.publicId === id);
    return opt?.label ?? null;
  });

  constructor() {
    effect(() => {
      if (!this.hasViewPermission()) {
        toastPermissionWarning(this.toast, this.i18n.translate('reportsHub.noPermission'), 'account-statements-report-perm-0');
      }
      if (!this.filterParentAccountId()) {
        toastPermissionWarning(this.toast, this.i18n.translate('accountStatements.selectParentPrompt'), 'account-statements-report-perm-1');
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

  protected rowDisplayName(row: {
    nameAr: string;
    nameEn: string;
    linkedEntityNameAr: string | null;
    linkedEntityNameEn: string | null;
  }): string {
    const base = this.lang() === 'ar' ? row.nameAr || row.nameEn : row.nameEn || row.nameAr;
    const linked =
      this.lang() === 'ar'
        ? row.linkedEntityNameAr || row.linkedEntityNameEn
        : row.linkedEntityNameEn || row.linkedEntityNameAr;
    if (linked && linked !== base) {
      return `${linked} (${base})`;
    }
    return base;
  }

  protected indentClass(depth: number): string {
    if (depth <= 0) {
      return '';
    }
    return `rep-indent-${Math.min(depth, 4)}`;
  }

  protected onParentChange(value: string): void {
    this.filterParentAccountId.set(value);
    if (value) {
      this.load();
    } else {
      this.report.set(null);
    }
  }

  protected init(): void {
    const saved = this.filterState.read();
    if (saved) {
      if (saved.from) {
        this.filterFrom.set(saved.from);
      }
      if (saved.to) {
        this.filterTo.set(saved.to);
      }
      if (saved.branchPublicId) {
        this.filterBranchId.set(saved.branchPublicId);
      }
    }

    this.accountsApi
      .getChart(true)
      .pipe(
        catchError(() => of([])),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (chart) => {
          const parents = buildParentAccountOptions(chart, this.lang());
          this.parentAccounts.set(parents);
          if (!this.filterParentAccountId() && parents.length) {
            this.filterParentAccountId.set(parents[0]!.publicId);
          }
          if (this.filterParentAccountId()) {
            this.load();
          }
        },
        error: () => this.parentAccounts.set([]),
      });
  }

  protected load(): void {
    const branchId = this.effectiveBranchId();
    const parentSelection = this.filterParentAccountId().trim();
    if (!branchId || !parentSelection || !this.hasViewPermission()) {
      return;
    }

    const parentId = parentSelection === ALL_PARENT_ACCOUNTS_VALUE ? null : parentSelection;

    this.filterState.write({
      branchPublicId: this.filterBranchId(),
      from: this.filterFrom(),
      to: this.filterTo(),
      costCenterPublicId: '',
    });
    this.filterState.recordLastReport('account-statements', 'كشوفات الحساب', 'Account statements');

    this.loading.set(true);
    this.reportsApi
      .getAccountStatementSummary(
        branchId,
        this.filterFrom(),
        this.filterTo(),
        parentId,
        this.showZero(),
      )
      .pipe(
        finalize(() => this.loading.set(false)),
        catchError((err) => {
          this.error.set(formatReportError(this.i18n, err));
          return of(null);
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (data) => this.report.set(data),
      });
  }

  protected openDetail(accountPublicId: string): void {
    if (!accountPublicId.trim()) {
      return;
    }
    void this.router.navigate([this.detailBasePath, accountPublicId], {
      queryParams: {
        from: this.filterFrom(),
        to: this.filterTo(),
        branch: this.effectiveBranchId(),
      },
    });
  }

  protected override buildPrintDocument(): PrintDocumentRequest {
    const rows = this.rows();
    const parentLabel = this.selectedParentLabel() ?? '';
    const t = this.totals();
    return buildAccountingReportDocument({
      title: this.i18n.translate('accountStatements.pageTitle'),
      subtitle: `${parentLabel} · ${this.filterFrom()} — ${this.filterTo()}`,
      totals: t
        ? [
            {
              label: this.i18n.translate('accountStatements.opening'),
              value: this.formatMoney(t.openingBalance),
            },
            {
              label: this.i18n.translate('accountStatements.totalDebit'),
              value: this.formatMoney(t.periodDebit),
            },
            {
              label: this.i18n.translate('accountStatements.totalCredit'),
              value: this.formatMoney(t.periodCredit),
            },
            {
              label: this.i18n.translate('accountStatements.currentBalance'),
              value: this.formatMoney(t.closingBalance),
              emphasize: true,
            },
          ]
        : undefined,
      columns: [
        { header: this.i18n.translate('accountStatements.colCode') },
        { header: this.i18n.translate('accountStatements.colName') },
        { header: this.i18n.translate('accountStatements.colOpening'), align: 'end' },
        { header: this.i18n.translate('accountStatements.colDebit'), align: 'end' },
        { header: this.i18n.translate('accountStatements.colCredit'), align: 'end' },
        { header: this.i18n.translate('accountStatements.colClosing'), align: 'end' },
      ],
      rows: rows.map((r) => [
        r.code,
        this.rowDisplayName(r),
        this.formatMoney(r.openingBalance),
        this.formatMoney(r.periodDebit),
        this.formatMoney(r.periodCredit),
        this.formatMoney(r.closingBalance),
      ]),
      footerRow: t
        ? [
            '',
            this.i18n.translate('reportsCommon.periodTotals'),
            this.formatMoney(t.openingBalance),
            this.formatMoney(t.periodDebit),
            this.formatMoney(t.periodCredit),
            this.formatMoney(t.closingBalance),
          ]
        : undefined,
      locale: this.lang() as 'ar' | 'en',
      fileName: this.reportFileName,
    });
  }
}
