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
import { PrintExportToolbarComponent } from '../../../core/print-export/components/print-export-toolbar/print-export-toolbar.component';
import type { PrintDocumentRequest } from '../../../core/print-export/models/print-document.model';
import { BaseReportComponent } from '../../../core/reporting/base-report.component';
import { JournalEntriesService } from '../../../core/accounting/journal-entries.service';
import { BranchLookupService } from '../../../core/branches/branch-lookup.service';
import { AuthService } from '../../../core/auth/auth.service';
import { TokenStore } from '../../../core/auth/token-store.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import type { BranchLookupItem } from '../../../core/models/branch-lookup.model';
import type { CostCenterLookupDto } from '../../../core/models/cost-center.model';
import { JournalEntryStatus } from '../../../core/models/journal-entry.model';
import { branchLookupLabel } from '../../journal-entries/journal-entry.utils';
import { accountingReportsAppPath } from '../accounting-reports.routes';
import { currentYearDateRange } from '../report-date.util';
import { formatReportError } from '../report-errors.util';
import { ReportCurrencyService } from '../report-currency.service';
import { ReportFilterStateService } from '../report-filter-state.service';
import { AppDateInputComponent } from '../../../core/forms/inputs/app-date-input.component';
import { normalizeFilterDateRange } from '../../../core/ui/management-summary.util';

@Component({
  selector: 'app-reports-hub',
  imports: [DecimalPipe, FormsModule, RouterLink, TranslatePipe, PrintExportToolbarComponent, AppDateInputComponent],
  templateUrl: './reports-hub.component.html',
  styleUrls: ['../rep-shared.scss', './reports-hub.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ReportsHubComponent extends BaseReportComponent {
  protected readonly error = createToastErrorSignal();
  protected readonly toast = inject(ToastService);
  private readonly auth = inject(AuthService);
  private readonly tokenStore = inject(TokenStore);
  private readonly reportsApi = inject(AccountingReportsService);
  private readonly journalApi = inject(JournalEntriesService);
  private readonly branchLookupApi = inject(BranchLookupService);
  private readonly costApi = inject(CostCentersService);
  private readonly filterState = inject(ReportFilterStateService);
  private readonly reportCurrency = inject(ReportCurrencyService);
  private readonly destroyRef = inject(DestroyRef);

  protected override readonly resourceCode = 'reports.view';

  protected override get reportFileName(): string {
    return 'reports-hub-summary';
  }

  protected readonly hubPath = accountingReportsAppPath();
  protected readonly trialPath = accountingReportsAppPath('trial-balance');
  protected readonly ledgerPath = accountingReportsAppPath('general-ledger');
  protected readonly statementsPath = accountingReportsAppPath('financial-statements');
  protected readonly cashFlowPath = accountingReportsAppPath('cash-flow');
  protected readonly accountStatementsPath = accountingReportsAppPath('account-statements');
  protected readonly budgetSummaryPath = accountingReportsAppPath('budget-summary');
  protected readonly partnerLedgerPath = accountingReportsAppPath('partner-ledger');

  protected readonly loading = signal(false);
  protected readonly branches = signal<BranchLookupItem[]>([]);
  protected readonly costCenters = signal<CostCenterLookupDto[]>([]);
  protected readonly pendingCount = signal<number | null>(null);
  protected readonly totalAssets = signal<number | null>(null);
  protected readonly assetsChangePercent = signal<number | null>(null);

  protected readonly filterBranchId = signal('');
  protected readonly filterFrom = signal(currentYearDateRange().from);
  protected readonly filterTo = signal(currentYearDateRange().to);
  protected readonly filterCostCenterId = signal('');

  protected readonly lastReportLabel = computed(() => {
    const last = this.filterState.readLastReport();
    if (!last) {
      return null;
    }
    return this.lang() === 'ar' ? last.labelAr : last.labelEn;
  });

  protected readonly lastReportTimeLabel = computed(() => {
    const last = this.filterState.readLastReport();
    if (!last?.at) {
      return null;
    }
    const rel = this.formatRelativeTime(last.at);
    return this.i18n.translate('reportsHub.widgetLastReportAgo', { time: rel });
  });

  protected readonly assetsTrendLabel = computed(() => {
    const pct = this.assetsChangePercent();
    if (pct === null || !Number.isFinite(pct) || Math.abs(pct) < 0.05) {
      return null;
    }
    const rounded = Math.abs(pct).toFixed(1);
    if (pct > 0) {
      return this.i18n.translate('reportsHub.widgetAssetsTrend', { percent: rounded });
    }
    return this.i18n.translate('reportsHub.widgetAssetsTrendDown', { percent: rounded });
  });

  protected readonly hasBranchContext = computed(() => !!this.effectiveBranchId());

  constructor() {
    effect(() => {
      if (!this.hasViewPermission()) {
        toastPermissionWarning(this.toast, this.i18n.translate('reportsHub.noPermission'), 'reports-hub-perm-0');
      }
      if (!this.hasBranchContext()) {
        toastPermissionWarning(this.toast, this.i18n.translate('reportsHub.noBranch'), 'reports-hub-perm-1');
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
            next: () => this.initFilters(),
            error: () => this.initFilters(),
          }),
        error: () => this.initFilters(),
      });
      this.branchLookupApi
        .getLookup()
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe({
          next: (items) => this.branches.set(items),
          error: () => this.branches.set([]),
        });
      this.costApi
        .lookup()
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe({
          next: (items) => this.costCenters.set(items),
          error: () => this.costCenters.set([]),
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
    const selected = this.filterBranchId().trim();
    if (selected) {
      return selected;
    }
    return this.tokenStore.getBranchPublicId() ?? '';
  }

  protected onFilterFromChange(value: string): void {
    const next = normalizeFilterDateRange(value, this.filterTo());
    this.filterFrom.set(next.from);
    this.filterTo.set(next.to);
  }

  protected onFilterToChange(value: string): void {
    this.filterTo.set(value);
  }

  protected branchLabel(id: string): string {
    const b = this.branches().find((x) => x.publicId === id);
    return b ? branchLookupLabel(b, this.lang()) : id;
  }

  protected formatMoney(n: number | null): string {
    if (n === null) {
      return '—';
    }
    return this.reportCurrency.formatAmount(n, this.lang());
  }

  protected applyFilters(): void {
    this.filterState.write({
      branchPublicId: this.filterBranchId(),
      from: this.filterFrom(),
      to: this.filterTo(),
      costCenterPublicId: this.filterCostCenterId(),
    });
    this.loadWidgets();
  }

  protected printLog(): void {
    super.printReport();
  }

  protected override buildPrintDocument(): PrintDocumentRequest {
    const locale = this.lang();
    const last = this.filterState.readLastReport();
    const lastLabel = last ? (locale === 'ar' ? last.labelAr : last.labelEn) : null;
    const filters = [
      {
        label: this.i18n.translate('reportsHub.branch'),
        value: this.branchLabel(this.effectiveBranchId()),
      },
      {
        label: `${this.i18n.translate('reportsHub.from')} — ${this.i18n.translate('reportsHub.to')}`,
        value: `${this.filterFrom()} — ${this.filterTo()}`,
      },
    ];
    const summaryCards = [
      {
        label: this.i18n.translate('reportsHub.widgetAssets'),
        value: this.formatMoney(this.totalAssets()),
      },
      {
        label: this.i18n.translate('reportsHub.widgetPending'),
        value: this.pendingCount() !== null ? String(this.pendingCount()) : '—',
      },
    ];
    if (lastLabel) {
      summaryCards.push({
        label: this.i18n.translate('reportsHub.widgetLastReport'),
        value: lastLabel,
      });
    }
    return {
      title: this.i18n.translate('reportsHub.pageTitle'),
      subtitle: this.i18n.translate('reportsHub.pageSubtitle'),
      filters,
      columns: [],
      rows: [],
      summaryCards,
      locale,
      direction: locale === 'en' ? 'ltr' : 'rtl',
    };
  }

  private initFilters(): void {
    const saved = this.filterState.read();
    const branch = this.tokenStore.getBranchPublicId() ?? '';
    if (saved) {
      this.filterBranchId.set(saved.branchPublicId || branch);
      this.filterFrom.set(saved.from || currentYearDateRange().from);
      this.filterTo.set(saved.to || currentYearDateRange().to);
      this.filterCostCenterId.set(saved.costCenterPublicId ?? '');
    } else {
      this.filterBranchId.set(branch);
    }
    if (this.hasViewPermission() && this.effectiveBranchId()) {
      this.loadWidgets();
    }
  }

  private loadWidgets(): void {
    const branchId = this.effectiveBranchId();
    if (!branchId || !this.hasViewPermission()) {
      return;
    }
    this.loading.set(true);
    const to = this.filterTo() || currentYearDateRange().to;
    const from = this.filterFrom() || currentYearDateRange().from;
    const costCenterPublicId = this.filterCostCenterId().trim() || null;
    forkJoin({
      balance: this.reportsApi.getBalanceSheet(branchId, to, costCenterPublicId).pipe(catchError(() => of(null))),
      balanceStart: this.reportsApi.getBalanceSheet(branchId, from, costCenterPublicId).pipe(catchError(() => of(null))),
      drafts: this.journalApi
        .listPaged({
          pageNumber: 1,
          pageSize: 1,
          branchPublicId: branchId,
          status: JournalEntryStatus.Draft,
        })
        .pipe(catchError(() => of(null))),
    })
      .pipe(
        finalize(() => this.loading.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: ({ balance, balanceStart, drafts }) => {
          const end = balance?.totalAssets ?? null;
          const start = balanceStart?.totalAssets ?? null;
          this.totalAssets.set(end);
          if (end !== null && start !== null && start > 0) {
            this.assetsChangePercent.set(((end - start) / start) * 100);
          } else {
            this.assetsChangePercent.set(null);
          }
          this.pendingCount.set(drafts?.totalCount ?? null);
        },
        error: (err) => this.error.set(formatReportError(this.i18n, err)),
      });
  }

  private formatRelativeTime(iso: string): string {
    const then = new Date(iso).getTime();
    const now = Date.now();
    const diffMin = Math.max(0, Math.floor((now - then) / 60_000));
    if (diffMin < 1) {
      return this.lang() === 'ar' ? 'لحظات' : 'moments';
    }
    if (diffMin < 60) {
      return this.lang() === 'ar' ? `${diffMin} دقيقة` : `${diffMin} min`;
    }
    const hours = Math.floor(diffMin / 60);
    if (hours < 24) {
      return this.lang() === 'ar'
        ? hours === 1
          ? 'ساعة'
          : `${hours} ساعات`
        : hours === 1
          ? '1 hour'
          : `${hours} hours`;
    }
    const days = Math.floor(hours / 24);
    return this.lang() === 'ar'
      ? days === 1
        ? 'يوم'
        : `${days} أيام`
      : days === 1
        ? '1 day'
        : `${days} days`;
  }
}
